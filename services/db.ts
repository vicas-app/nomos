import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  getDocs, 
  orderBy, 
  runTransaction,
  limit,
  getDoc,
  setDoc
} from 'firebase/firestore';
import { db } from './firebase';
import { Queue, Ticket, TicketStatus } from '../types';

const QUEUES_COLLECTION = 'queues';
const NAMES_SUBCOLLECTION = 'names';

// Helper to convert Firestore doc to local type
const convertDoc = <T>(docSnap: any): T => {
  return { id: docSnap.id, ...docSnap.data() } as T;
};

export const DBService = {
  // --- SUBSCRIPTIONS (Real-time) ---

  subscribeToQueues: (ownerId: string, callback: (queues: Queue[]) => void) => {
    const q = query(
      collection(db, QUEUES_COLLECTION), 
      where('ownerId', '==', ownerId)
    );
    
    return onSnapshot(q, (snapshot) => {
      const queues = snapshot.docs.map(doc => convertDoc<Queue>(doc));
      callback(queues);
    });
  },

  subscribeToQueue: (queueId: string, callback: (queue: Queue | null) => void) => {
    return onSnapshot(doc(db, QUEUES_COLLECTION, queueId), (docSnap) => {
      if (docSnap.exists()) {
        callback(convertDoc<Queue>(docSnap));
      } else {
        callback(null);
      }
    });
  },

  subscribeToTickets: (queueId: string, callback: (tickets: Ticket[]) => void) => {
    // Tickets are now in queues/{queueId}/names
    const q = query(
      collection(db, QUEUES_COLLECTION, queueId, NAMES_SUBCOLLECTION)
    );

    return onSnapshot(q, (snapshot) => {
      const tickets = snapshot.docs.map(doc => convertDoc<Ticket>(doc));
      callback(tickets);
    });
  },

  // --- ACTIONS ---

  createQueue: async (name: string, description: string, ownerId: string): Promise<Queue> => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    const newQueueData: Omit<Queue, 'id'> = {
      code,
      name,
      description,
      ownerId,
      isActive: true,
      averageServiceTimeMinutes: 5,
      currentNumber: 0,
      lastNumberAssigned: 0,
    };

    const docRef = await addDoc(collection(db, QUEUES_COLLECTION), newQueueData);
    return { id: docRef.id, ...newQueueData };
  },

  joinQueue: async (code: string, userName: string): Promise<{ ticket: Ticket; queue: Queue } | null> => {
    // 1. Find Queue by Code
    const qQuery = query(collection(db, QUEUES_COLLECTION), where('code', '==', code), where('isActive', '==', true), limit(1));
    const qSnapshot = await getDocs(qQuery);
    
    if (qSnapshot.empty) return null;
    const queueDoc = qSnapshot.docs[0];
    const queueId = queueDoc.id;

    // 2. Transaction to safely increment number and add ticket to subcollection
    return await runTransaction(db, async (transaction) => {
      const qDocRef = doc(db, QUEUES_COLLECTION, queueId);
      const qDocSnap = await transaction.get(qDocRef);
      if (!qDocSnap.exists()) throw "Queue does not exist!";
      
      const queueData = qDocSnap.data() as Queue;
      const nextNumber = queueData.lastNumberAssigned + 1;

      // Find Max Sort Order in the specific subcollection
      // Note: We need to perform this query. Since we can't easily do aggregation queries inside a transaction 
      // with all SDKs or without blocking, we'll read all tickets for this queue (usually acceptable for queue size < 1000).
      // If scalability is a concern, we would store maxSortOrder on the queue document itself.
      // For now, let's store `lastSortOrder` on the queue doc to make this efficient!
      // But to avoid schema migration issues right now, I'll do a read.
      
      // OPTIMIZATION: Just read tickets.
      const namesCollectionRef = collection(db, QUEUES_COLLECTION, queueId, NAMES_SUBCOLLECTION);
      const tSnap = await getDocs(namesCollectionRef); // Read outside if possible, but for consistency we do it here (or assume minimal race on sortOrder visual)
      
      let maxSort = 0;
      tSnap.forEach(d => {
        const t = d.data();
        const so = t.sortOrder ?? t.number;
        if (so > maxSort) maxSort = so;
      });
      
      const nextSortOrder = Math.max(maxSort + 1, nextNumber);

      const newTicketData: Omit<Ticket, 'id'> = {
        queueId,
        name: userName,
        number: nextNumber,
        status: TicketStatus.WAITING,
        joinedAt: Date.now(),
        suspensionCount: 0,
        sortOrder: nextSortOrder,
      };

      const newTicketRef = doc(namesCollectionRef); // Auto-ID in subcollection
      
      transaction.update(qDocRef, { lastNumberAssigned: nextNumber });
      transaction.set(newTicketRef, newTicketData);

      return {
        ticket: { id: newTicketRef.id, ...newTicketData },
        queue: { id: queueId, ...queueData, lastNumberAssigned: nextNumber }
      };
    });
  },

  updateTicketStatus: async (ticketId: string, status: TicketStatus, queueId: string, ticketNumber?: number) => {
    const updates: any = { status };
    if (status === TicketStatus.SERVING) updates.servedAt = Date.now();
    if (status === TicketStatus.COMPLETED) updates.completedAt = Date.now();

    // Must use queueId to find the doc in subcollection
    const ticketRef = doc(db, QUEUES_COLLECTION, queueId, NAMES_SUBCOLLECTION, ticketId);
    await updateDoc(ticketRef, updates);

    // If serving, update queue current number
    if (status === TicketStatus.SERVING && ticketNumber) {
       await updateDoc(doc(db, QUEUES_COLLECTION, queueId), { currentNumber: ticketNumber });
    }
  },

  suspendTicket: async (ticketId: string, queueId: string): Promise<void> => {
    await runTransaction(db, async (transaction) => {
      // Path is specific now
      const tRef = doc(db, QUEUES_COLLECTION, queueId, NAMES_SUBCOLLECTION, ticketId);
      const tSnap = await transaction.get(tRef);
      if (!tSnap.exists()) throw "Ticket not found";
      
      const ticket = tSnap.data() as Ticket;
      const newSuspensionCount = (ticket.suspensionCount || 0) + 1;

      if (newSuspensionCount >= 5) {
        transaction.update(tRef, { 
          status: TicketStatus.CANCELLED,
          completedAt: Date.now(),
          suspensionCount: newSuspensionCount
        });
        return;
      }

      // Logic to move down 5 spots
      // Get all waiting tickets for this queue subcollection
      const q = query(
          collection(db, QUEUES_COLLECTION, queueId, NAMES_SUBCOLLECTION), 
          where('status', '==', TicketStatus.WAITING)
      );
      const qSnap = await getDocs(q);
      
      const waiting = qSnap.docs
        .map(d => ({ id: d.id, ...d.data() } as Ticket))
        .filter(t => t.id !== ticketId)
        .sort((a, b) => (a.sortOrder ?? a.number) - (b.sortOrder ?? b.number));
      
      let newSortOrder;
      const insertAfterIndex = 4; // Skip 5 people (0-4)
      
      if (waiting.length <= insertAfterIndex) {
         // Put at end
         const last = waiting[waiting.length - 1];
         const maxSort = last ? (last.sortOrder ?? last.number) : (ticket.sortOrder ?? ticket.number);
         newSortOrder = maxSort + 1;
      } else {
         // Insert between index 4 and 5
         const prev = waiting[insertAfterIndex];
         const next = waiting[insertAfterIndex + 1];
         const prevOrder = prev.sortOrder ?? prev.number;
         
         if (!next) {
             newSortOrder = prevOrder + 1;
         } else {
             const nextOrder = next.sortOrder ?? next.number;
             newSortOrder = prevOrder + ((nextOrder - prevOrder) / 2);
         }
      }

      transaction.update(tRef, {
        status: TicketStatus.WAITING,
        servedAt: null, // Reset servedAt if it was serving
        suspensionCount: newSuspensionCount,
        sortOrder: newSortOrder
      });
    });
  },

  getQueueByCode: async (code: string): Promise<Queue | null> => {
    const q = query(collection(db, QUEUES_COLLECTION), where('code', '==', code), where('isActive', '==', true), limit(1));
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;
    return convertDoc<Queue>(snapshot.docs[0]);
  },

  getQueueById: async (id: string): Promise<Queue | null> => {
    const d = await getDoc(doc(db, QUEUES_COLLECTION, id));
    if (d.exists()) return convertDoc<Queue>(d);
    return null;
  }
};