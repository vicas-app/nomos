import { Queue, Ticket, TicketStatus } from '../types';

// Helper to generate IDs
const generateId = () => Math.random().toString(36).substr(2, 9);
const generateCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const STORAGE_KEYS = {
  QUEUES: 'qai_queues',
  TICKETS: 'qai_tickets',
  USER: 'qai_user' // Simulate logged in admin
};

export const MockDB = {
  getQueues: (): Queue[] => {
    const data = localStorage.getItem(STORAGE_KEYS.QUEUES);
    return data ? JSON.parse(data) : [];
  },

  saveQueues: (queues: Queue[]) => {
    localStorage.setItem(STORAGE_KEYS.QUEUES, JSON.stringify(queues));
  },

  getTickets: (): Ticket[] => {
    const data = localStorage.getItem(STORAGE_KEYS.TICKETS);
    return data ? JSON.parse(data) : [];
  },

  saveTickets: (tickets: Ticket[]) => {
    localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(tickets));
  },

  createQueue: (name: string, description: string, ownerId: string): Queue => {
    const queues = MockDB.getQueues();
    const newQueue: Queue = {
      id: generateId(),
      code: generateCode(),
      name,
      description,
      ownerId,
      isActive: true,
      averageServiceTimeMinutes: 5,
      currentNumber: 0,
      lastNumberAssigned: 0,
    };
    queues.push(newQueue);
    MockDB.saveQueues(queues);
    return newQueue;
  },

  joinQueue: (code: string, userName: string): { ticket: Ticket; queue: Queue } | null => {
    const queues = MockDB.getQueues();
    const queueIndex = queues.findIndex(q => q.code === code && q.isActive);
    
    if (queueIndex === -1) return null;

    const queue = queues[queueIndex];
    queue.lastNumberAssigned += 1;
    
    // Calculate proper sort order to ensure they go to the end
    // even if others have been reordered/suspended
    const allTickets = MockDB.getTickets().filter(t => t.queueId === queue.id);
    const maxSort = allTickets.length > 0 
        ? Math.max(...allTickets.map(t => t.sortOrder ?? t.number))
        : 0;

    // Ensure strict monotonicity for sortOrder
    const nextSortOrder = Math.max(maxSort + 1, queue.lastNumberAssigned);

    const newTicket: Ticket = {
      id: generateId(),
      queueId: queue.id,
      name: userName,
      number: queue.lastNumberAssigned,
      status: TicketStatus.WAITING,
      joinedAt: Date.now(),
      suspensionCount: 0,
      sortOrder: nextSortOrder,
    };

    const tickets = MockDB.getTickets();
    tickets.push(newTicket);
    
    // Update queue state
    queues[queueIndex] = queue;
    MockDB.saveQueues(queues);
    MockDB.saveTickets(tickets);

    return { ticket: newTicket, queue };
  },

  updateTicketStatus: (ticketId: string, status: TicketStatus) => {
    const tickets = MockDB.getTickets();
    const index = tickets.findIndex(t => t.id === ticketId);
    if (index === -1) return;

    const ticket = tickets[index];
    ticket.status = status;
    
    if (status === TicketStatus.SERVING) ticket.servedAt = Date.now();
    if (status === TicketStatus.COMPLETED) ticket.completedAt = Date.now();

    MockDB.saveTickets(tickets);

    // If serving, update queue current number
    if (status === TicketStatus.SERVING) {
      const queues = MockDB.getQueues();
      const qIndex = queues.findIndex(q => q.id === ticket.queueId);
      if (qIndex !== -1) {
        queues[qIndex].currentNumber = ticket.number;
        MockDB.saveQueues(queues);
      }
    }
  },

  suspendTicket: (ticketId: string): Ticket | null => {
    const tickets = MockDB.getTickets();
    const index = tickets.findIndex(t => t.id === ticketId);
    if (index === -1) return null;

    const ticket = tickets[index];
    // Initialize if undefined (migration)
    ticket.suspensionCount = (ticket.suspensionCount || 0) + 1;

    // Check suspension limit
    if (ticket.suspensionCount >= 5) {
        ticket.status = TicketStatus.CANCELLED;
        ticket.completedAt = Date.now(); 
    } else {
        ticket.status = TicketStatus.WAITING;
        ticket.servedAt = undefined;

        // Logic to move down 5 spots
        // Get all WAITING tickets for this queue, sorted
        const waiting = tickets
            .filter(t => t.queueId === ticket.queueId && t.status === TicketStatus.WAITING && t.id !== ticketId)
            .sort((a, b) => (a.sortOrder ?? a.number) - (b.sortOrder ?? b.number));
        
        // We want to skip 5 people (insert after index 4)
        const insertAfterIndex = 4;
        
        if (waiting.length <= insertAfterIndex) {
             // Put at end
             const last = waiting[waiting.length - 1];
             const maxSort = last ? (last.sortOrder ?? last.number) : (ticket.sortOrder ?? ticket.number);
             ticket.sortOrder = maxSort + 1;
        } else {
             // Insert between index 4 and index 5
             const prev = waiting[insertAfterIndex];
             const next = waiting[insertAfterIndex + 1];
             const prevOrder = prev.sortOrder ?? prev.number;
             
             if (!next) {
                 ticket.sortOrder = prevOrder + 1;
             } else {
                 const nextOrder = next.sortOrder ?? next.number;
                 ticket.sortOrder = prevOrder + ((nextOrder - prevOrder) / 2);
             }
        }
    }

    tickets[index] = ticket;
    MockDB.saveTickets(tickets);
    return ticket;
  },

  getQueueByCode: (code: string): Queue | undefined => {
    return MockDB.getQueues().find(q => q.code === code);
  },
  
  getQueueById: (id: string): Queue | undefined => {
    return MockDB.getQueues().find(q => q.id === id);
  },

  getTicketsByQueue: (queueId: string): Ticket[] => {
    return MockDB.getTickets().filter(t => t.queueId === queueId);
  }
};