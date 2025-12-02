import React, { useState, useEffect } from 'react';
import { Queue, Ticket, TicketStatus } from '../types';
import { DBService } from '../services/db';
import { Button } from './Button';

interface PublicViewProps {
  onBack: () => void;
}

export const PublicView: React.FC<PublicViewProps> = ({ onBack }) => {
  // View State
  const [step, setStep] = useState<'ENTER_CODE' | 'MONITOR'>('ENTER_CODE');
  const [checkingSaved, setCheckingSaved] = useState(true);
  
  // Data State
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [currentQueue, setCurrentQueue] = useState<Queue | null>(null);
  const [allTickets, setAllTickets] = useState<Ticket[]>([]);
  const [myTickets, setMyTickets] = useState<Ticket[]>([]); // Tickets created in this session
  
  // Join Modal State
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [joinNames, setJoinNames] = useState<string[]>(['']);
  const [isJoining, setIsJoining] = useState(false);

  // Check for saved session on mount
  useEffect(() => {
    const checkSavedSession = async () => {
        const savedCode = localStorage.getItem('nomos_last_queue_code');
        if (savedCode) {
            try {
                const queue = await DBService.getQueueByCode(savedCode);
                if (queue && queue.isActive) {
                    setCode(savedCode);
                    setCurrentQueue(queue);
                    setStep('MONITOR');
                } else {
                    // Invalid or inactive, clear storage
                    localStorage.removeItem('nomos_last_queue_code');
                }
            } catch (err) {
                console.error("Error restoring session:", err);
            }
        }
        setCheckingSaved(false);
    };
    
    checkSavedSession();
  }, []);

  // Subscribe to Queue and Tickets
  useEffect(() => {
    let unsubscribeQueue: () => void;
    let unsubscribeTickets: () => void;

    if (step === 'MONITOR' && currentQueue) {
      // 1. Subscribe to Queue updates
      unsubscribeQueue = DBService.subscribeToQueue(currentQueue.id, (updatedQueue) => {
        if (updatedQueue) {
          setCurrentQueue(updatedQueue);
        } else {
          // Queue was deleted?
          setError('Queue no longer exists.');
          setStep('ENTER_CODE');
          localStorage.removeItem('nomos_last_queue_code');
        }
      });

      // 2. Subscribe to Tickets
      unsubscribeTickets = DBService.subscribeToTickets(currentQueue.id, (tickets) => {
        setAllTickets(tickets);
        
        // Update local "my tickets" from localStorage persistence
        try {
            const stored = JSON.parse(localStorage.getItem('nomos_my_tickets') || '[]');
            // Filter ids that belong to this queue
            const myTicketIds = new Set(stored.filter((t: any) => t.queueId === currentQueue.id).map((t: any) => t.id));
            
            const updatedMyTickets = tickets.filter(ticket => myTicketIds.has(ticket.id));
            setMyTickets(updatedMyTickets);
        } catch (e) {
            console.error("Error loading local tickets", e);
        }
      });
    }

    return () => {
      if (unsubscribeQueue) unsubscribeQueue();
      if (unsubscribeTickets) unsubscribeTickets();
    };
  }, [step, currentQueue?.id]);

  // Handlers
  const handleEnterQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
        const queue = await DBService.getQueueByCode(code);
        if (queue && queue.isActive) {
            setCurrentQueue(queue);
            setStep('MONITOR');
            // Persist code so user can return without typing
            localStorage.setItem('nomos_last_queue_code', code);
        } else {
            setError('Invalid code or queue is not active.');
        }
    } catch (err) {
        console.error(err);
        setError('Error connecting to service.');
    }
  };

  const handleExitQueue = () => {
      localStorage.removeItem('nomos_last_queue_code');
      setCurrentQueue(null);
      setStep('ENTER_CODE');
      setCode('');
  };

  const handleNameChange = (index: number, value: string) => {
    const newNames = [...joinNames];
    newNames[index] = value;
    setJoinNames(newNames);
  };

  const addNameField = () => {
    if (joinNames.length < 6) {
        setJoinNames([...joinNames, '']);
    }
  };

  const removeNameField = (index: number) => {
    if (joinNames.length > 1) {
        const newNames = joinNames.filter((_, i) => i !== index);
        setJoinNames(newNames);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!currentQueue) return;

      const validNames = joinNames.filter(n => n.trim() !== '');
      if (validNames.length === 0) return;

      setIsJoining(true);
      const newTickets: Ticket[] = [];
      
      try {
          // Join strictly sequentially to avoid race condition locally (transaction handles server side)
          for (const name of validNames) {
              const result = await DBService.joinQueue(currentQueue.code, name);
              if (result) {
                  newTickets.push(result.ticket);
                  
                  // Persist to LocalStorage
                  const stored = JSON.parse(localStorage.getItem('nomos_my_tickets') || '[]');
                  stored.push({ id: result.ticket.id, queueId: currentQueue.id });
                  localStorage.setItem('nomos_my_tickets', JSON.stringify(stored));
              }
          }
          // State update happens via subscription callback mostly, but we can optimistically add
          setMyTickets(prev => [...prev, ...newTickets]);
          setJoinNames(['']); // Reset form
          setIsJoinModalOpen(false); // Close modal
      } catch (err) {
          console.error(err);
          alert("Failed to join queue. Please try again.");
      } finally {
          setIsJoining(false);
      }
  };

  // Helper
  const formatTicketNum = (num: number) => `#${num.toString().padStart(3, '0')}`;

  if (checkingSaved) {
      return (
          <div className="min-h-screen bg-gray-50 flex items-center justify-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
          </div>
      );
  }

  // --- VIEW: ENTER CODE ---
  if (step === 'ENTER_CODE') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center pt-20 px-4">
        {/* Back Button */}
        <div className="w-full max-w-md mb-6">
           <button onClick={onBack} className="flex items-center text-gray-500 hover:text-gray-700 transition-colors">
                <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path></svg>
                Back to Home
           </button>
        </div>

        {/* Card */}
        <div className="bg-white rounded-3xl shadow-xl p-8 w-full max-w-md border border-gray-100">
            <div className="text-center mb-8">
               <h2 className="text-3xl font-extrabold text-gray-900 tracking-tight">Find a Queue</h2>
               <p className="mt-3 text-gray-500 leading-relaxed">Enter the 6-character code provided by the establishment to see the live status.</p>
            </div>
            
            <form className="space-y-6" onSubmit={handleEnterQueue}>
              <div>
                <label htmlFor="code" className="block text-sm font-semibold text-gray-700 mb-2">
                  Queue Code
                </label>
                <div>
                  <input
                    id="code"
                    name="code"
                    type="text"
                    required
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="block w-full bg-gray-800 border border-gray-700 rounded-xl py-4 px-4 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-center text-2xl tracking-[0.2em] font-mono uppercase shadow-inner transition-all"
                    placeholder="A1B2C3"
                    autoComplete="off"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 p-3 flex items-center justify-center text-red-600 text-sm">
                   <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                   {error}
                </div>
              )}

              <div>
                <Button type="submit" className="w-full py-4 text-lg font-bold rounded-xl shadow-lg shadow-indigo-200 hover:shadow-indigo-300 transition-all">
                  View Queue
                </Button>
              </div>
            </form>
        </div>
      </div>
    );
  }

  // --- VIEW: MONITOR ---
  // SORT BY SORTORDER to match Admin view (e.g. if someone is suspended, they move down here too)
  const waitingTickets = allTickets
      .filter(t => t.status === TicketStatus.WAITING)
      .sort((a, b) => (a.sortOrder ?? a.number) - (b.sortOrder ?? b.number));
  
  const servingTicket = allTickets.find(t => t.status === TicketStatus.SERVING);
  const nextUp = waitingTickets.slice(0, 10);
  const myActiveTicketIds = new Set(myTickets.map(t => t.id));

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col relative">
      {/* Header */}
      <header className="bg-white shadow-sm sticky top-0 z-10">
          <div className="max-w-3xl mx-auto px-4 py-4 flex justify-between items-center">
              <div>
                  <h1 className="text-lg sm:text-xl font-bold text-gray-900 leading-tight truncate max-w-[200px] sm:max-w-none">{currentQueue?.name}</h1>
                  <p className="text-xs text-gray-500">Code: <span className="font-mono">{currentQueue?.code}</span></p>
              </div>
              <Button variant="ghost" onClick={handleExitQueue} className="text-sm text-red-500 hover:text-red-700 hover:bg-red-50">Exit</Button>
          </div>
      </header>

      {/* Main Content with padding at bottom for FAB */}
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-6 space-y-6 pb-32">
          
          {/* NOW SERVING CARD */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="bg-indigo-600 px-6 py-3">
                  <h2 className="text-white font-semibold flex items-center gap-2">
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-200 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
                      </span>
                      Now Serving
                  </h2>
              </div>
              <div className="p-8 text-center">
                  {servingTicket ? (
                      <div>
                          <div className="text-6xl font-black text-indigo-600 tracking-tighter mb-2">{formatTicketNum(servingTicket.number)}</div>
                          <div className="text-xl font-medium text-gray-800 break-words">{servingTicket.name}</div>
                      </div>
                  ) : (
                      <div className="text-gray-400 py-4">
                          <p className="text-lg">Waiting for service to start...</p>
                      </div>
                  )}
              </div>
          </div>

          {/* MY TICKETS SECTION (If joined) */}
          {myTickets.length > 0 && (
              <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl p-4 border border-indigo-100">
                  <h3 className="text-indigo-900 font-bold mb-3 flex items-center gap-2">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"></path></svg>
                      My Tickets
                  </h3>
                  <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                      {myTickets.map(ticket => {
                          const isServing = ticket.status === TicketStatus.SERVING;
                          const isCompleted = ticket.status === TicketStatus.COMPLETED;
                          
                          let statusColor = "bg-white border-indigo-100 text-indigo-900";
                          let badge = "Waiting";
                          
                          if (isServing) {
                              statusColor = "bg-green-100 border-green-200 text-green-800";
                              badge = "Serving Now!";
                          } else if (isCompleted) {
                              statusColor = "bg-gray-100 border-gray-200 text-gray-500";
                              badge = "Done";
                          }

                          return (
                              <div key={ticket.id} className={`flex-shrink-0 w-32 rounded-lg border p-3 flex flex-col items-center ${statusColor}`}>
                                  <div className="text-xs font-bold uppercase mb-1 opacity-70">{badge}</div>
                                  <div className="text-2xl font-black">{formatTicketNum(ticket.number)}</div>
                                  <div className="text-xs truncate max-w-full w-full text-center">{ticket.name}</div>
                              </div>
                          );
                      })}
                  </div>
              </div>
          )}

          {/* UP NEXT LIST */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <h3 className="text-gray-900 font-bold mb-4 flex justify-between items-center">
                  <span>Up Next</span>
                  <span className="text-xs font-normal text-gray-500 bg-gray-100 px-2 py-1 rounded-full">Total Waiting: {waitingTickets.length}</span>
              </h3>
              
              {nextUp.length === 0 ? (
                  <p className="text-gray-500 italic text-center py-8">Line is empty.</p>
              ) : (
                  <div className="space-y-3">
                      {nextUp.map((ticket, idx) => (
                          <div 
                              key={ticket.id} 
                              className={`flex items-center justify-between p-3 rounded-lg border ${myActiveTicketIds.has(ticket.id) ? 'bg-indigo-50 border-indigo-200 ring-1 ring-indigo-300' : 'bg-gray-50 border-transparent'}`}
                          >
                              <div className="flex items-center gap-3 overflow-hidden">
                                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-white flex items-center justify-center text-sm font-bold text-gray-500 border border-gray-200">
                                      {idx + 1}
                                  </div>
                                  <div className="min-w-0">
                                      <div className={`font-bold ${myActiveTicketIds.has(ticket.id) ? 'text-indigo-700' : 'text-gray-900'}`}>{formatTicketNum(ticket.number)}</div>
                                      <div className="text-sm text-gray-600 truncate">{ticket.name}</div>
                                  </div>
                              </div>
                          </div>
                      ))}
                      {waitingTickets.length > 10 && (
                          <div className="text-center text-sm text-gray-400 py-2">
                              + {waitingTickets.length - 10} more in line
                          </div>
                      )}
                  </div>
              )}
          </div>
      </main>

      {/* FLOATING ACTION BUTTON */}
      <div className="fixed bottom-6 right-6 z-20 flex flex-col items-end gap-4">
          
          {/* JOIN BUTTON (FAB) */}
          <button 
              onClick={() => setIsJoinModalOpen(true)}
              className="bg-indigo-600 text-white w-14 h-14 rounded-full shadow-lg hover:bg-indigo-700 transition-all hover:scale-105 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              aria-label="Join Queue"
          >
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path></svg>
          </button>
      </div>

      {/* JOIN MODAL */}
      {isJoinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black bg-opacity-50 backdrop-blur-sm">
           <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-w-sm w-full p-6 animate-in slide-in-from-bottom-10 fade-in duration-300">
              <div className="flex justify-between items-center mb-4">
                  <h3 className="text-xl font-bold text-gray-900">Join the Queue</h3>
                  <button onClick={() => setIsJoinModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                  </button>
              </div>
              <form onSubmit={handleJoinSubmit} className="space-y-3">
                  <div className="max-h-[50vh] overflow-y-auto space-y-3 pr-1">
                      {joinNames.map((name, idx) => (
                          <div key={idx} className="flex gap-2">
                              <input 
                                  type="text" 
                                  value={name}
                                  onChange={(e) => handleNameChange(idx, e.target.value)}
                                  placeholder={`Name ${idx + 1}`}
                                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm border p-2.5"
                                  autoFocus={idx === joinNames.length - 1}
                              />
                              {joinNames.length > 1 && (
                                  <button type="button" onClick={() => removeNameField(idx)} className="text-red-400 hover:text-red-600 p-2">
                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                  </button>
                              )}
                          </div>
                      ))}
                  </div>
                  
                  {joinNames.length < 6 && (
                      <button type="button" onClick={addNameField} className="text-sm text-indigo-600 font-medium hover:text-indigo-800 flex items-center gap-1 py-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
                          Add another person
                      </button>
                  )}

                  <div className="pt-2">
                      <Button type="submit" className="w-full" isLoading={isJoining} disabled={isJoining}>
                        {isJoining ? 'Joining...' : `Get Ticket${joinNames.length > 1 ? 's' : ''}`}
                      </Button>
                  </div>
              </form>
           </div>
        </div>
      )}
    </div>
  );
};