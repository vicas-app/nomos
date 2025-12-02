import React, { useState, useEffect } from 'react';
import { Queue, Ticket, TicketStatus, User } from '../types';
import { DBService } from '../services/db';
import { Button } from './Button';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface AdminViewProps {
  user: User;
  onLogout: () => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ user, onLogout }) => {
  const [queues, setQueues] = useState<Queue[]>([]);
  const [selectedQueue, setSelectedQueue] = useState<Queue | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newQueueName, setNewQueueName] = useState('');
  const [newQueueDesc, setNewQueueDesc] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [loadingAction, setLoadingAction] = useState(false);

  // Subscribe to queues
  useEffect(() => {
    const unsubscribe = DBService.subscribeToQueues(user.id, (updatedQueues) => {
      setQueues(updatedQueues);
      // Update selected queue if it exists in the update
      if (selectedQueue) {
        const found = updatedQueues.find(q => q.id === selectedQueue.id);
        if (found) setSelectedQueue(found);
      }
    });
    return () => unsubscribe();
  }, [user.id, selectedQueue?.id]);

  // Subscribe to tickets when queue is selected
  useEffect(() => {
    if (selectedQueue) {
      const unsubscribe = DBService.subscribeToTickets(selectedQueue.id, (updatedTickets) => {
        setTickets(updatedTickets);
      });
      return () => unsubscribe();
    }
  }, [selectedQueue?.id]);

  // Close mobile menu when queue is selected
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [selectedQueue]);

  const handleCreateQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQueueName) return;
    try {
        const newQ = await DBService.createQueue(newQueueName, newQueueDesc, user.id);
        setShowCreateModal(false);
        setNewQueueName('');
        setNewQueueDesc('');
        setSelectedQueue(newQ);
    } catch (err) {
        console.error("Error creating queue", err);
    }
  };

  const updateTicket = async (ticketId: string, status: TicketStatus) => {
    if (!selectedQueue) return;
    const ticket = tickets.find(t => t.id === ticketId);
    try {
        await DBService.updateTicketStatus(ticketId, status, selectedQueue.id, ticket?.number);
    } catch (err) {
        console.error("Error updating ticket", err);
    }
  };

  // Sort by sortOrder first, then number
  const waitingTickets = tickets
    .filter(t => t.status === TicketStatus.WAITING)
    .sort((a, b) => (a.sortOrder ?? a.number) - (b.sortOrder ?? b.number));
    
  const servingTicket = tickets.find(t => t.status === TicketStatus.SERVING);

  const handleDone = async () => {
    if (!servingTicket || !selectedQueue) return;
    setLoadingAction(true);
    try {
        await DBService.updateTicketStatus(servingTicket.id, TicketStatus.COMPLETED, selectedQueue.id);
        if (waitingTickets.length > 0) {
            const next = waitingTickets[0];
            await DBService.updateTicketStatus(next.id, TicketStatus.SERVING, selectedQueue.id, next.number);
        }
    } catch (err) {
        console.error("Error handling done", err);
    } finally {
        setLoadingAction(false);
    }
  };

  const handleSuspend = async () => {
    if (!servingTicket || !selectedQueue) return;
    setLoadingAction(true);
    try {
        await DBService.suspendTicket(servingTicket.id, selectedQueue.id);
    } catch (err) {
        console.error("Error suspending ticket", err);
    } finally {
        setLoadingAction(false);
    }
  };

  const formatTicketNum = (num: number) => `#${num.toString().padStart(3, '0')}`;

  const completedTickets = tickets.filter(t => t.status === TicketStatus.COMPLETED);
  const cancelledTickets = tickets.filter(t => t.status === TicketStatus.CANCELLED);
  
  const chartData = [
    { name: 'Waiting', count: waitingTickets.length },
    { name: 'Served', count: completedTickets.length },
    { name: 'Removed', count: cancelledTickets.length },
    { name: 'Total', count: tickets.length },
  ];

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden relative font-sans">
      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm z-30 lg:hidden transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        ></div>
      )}

      {/* Sidebar Navigation */}
      <div className={`fixed inset-y-0 left-0 z-40 w-72 bg-white border-r border-gray-100 shadow-xl lg:shadow-none flex flex-col transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-6 border-b border-gray-50">
            <h2 className="text-2xl font-bold text-indigo-600 flex items-center gap-2 tracking-tight">
                <span className="bg-indigo-600 text-white p-1 rounded-lg">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
                </span>
                Nomos Admin
            </h2>
            <div className="flex items-center gap-3 mt-6 p-3 bg-gray-50 rounded-xl">
                <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold">
                    {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="overflow-hidden">
                    <p className="text-sm font-semibold text-gray-900 truncate">{user.name}</p>
                    <p className="text-xs text-gray-500 truncate">Administrator</p>
                </div>
            </div>
        </div>
        
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-2">
          <div className="flex justify-between items-center mb-4 px-2">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Your Queues</h3>
            <button onClick={() => setShowCreateModal(true)} className="text-indigo-600 hover:bg-indigo-50 p-1.5 rounded-lg transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
            </button>
          </div>
          
          {queues.length === 0 && (
             <div className="text-center py-8 px-4 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                 <p className="text-sm text-gray-500">No queues found.</p>
                 <button onClick={() => setShowCreateModal(true)} className="text-sm text-indigo-600 font-medium mt-2">Create one</button>
             </div>
          )}

          {queues.map(q => (
            <button
              key={q.id}
              onClick={() => setSelectedQueue(q)}
              className={`w-full text-left px-4 py-3.5 rounded-xl transition-all duration-200 group ${selectedQueue?.id === q.id ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold truncate pr-2">{q.name}</span>
                {q.isActive && (
                    <span className={`flex-shrink-0 w-2 h-2 rounded-full ${selectedQueue?.id === q.id ? 'bg-green-300' : 'bg-green-500'}`}></span>
                )}
              </div>
              <div className={`text-xs flex items-center gap-1 ${selectedQueue?.id === q.id ? 'text-indigo-200' : 'text-gray-400 group-hover:text-gray-500'}`}>
                <span className="font-mono opacity-80">{q.code}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-gray-100">
          <Button variant="ghost" onClick={onLogout} className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50 gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
            Sign Out
          </Button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden w-full bg-gray-50/50">
        {selectedQueue ? (
          <>
            <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-20 px-4 sm:px-8 py-4 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <button 
                    onClick={() => setIsMobileMenuOpen(true)}
                    className="lg:hidden p-2 -ml-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"
                >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h7"></path></svg>
                </button>
                <div>
                    <h1 className="text-xl font-bold text-gray-900 leading-tight truncate max-w-[150px] sm:max-w-md">{selectedQueue.name}</h1>
                    <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-gray-500 hidden sm:inline">Join Code:</span>
                        <span className="text-xs font-mono font-bold bg-gray-100 text-gray-700 px-2 py-0.5 rounded border border-gray-200">{selectedQueue.code}</span>
                    </div>
                </div>
              </div>
            </header>

            <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
              
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                
                {/* LEFT COLUMN: Queue Management */}
                <div className="xl:col-span-8 space-y-6">
                  
                  {/* CURRENTLY SERVING */}
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="bg-gray-50/50 px-6 py-4 border-b border-gray-100 flex justify-between items-center">
                        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">Now Serving</h2>
                        {servingTicket && <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 animate-pulse">Active</span>}
                    </div>
                    
                    <div className="p-6 sm:p-8">
                      {servingTicket ? (
                        <div className="flex flex-col md:flex-row items-center md:justify-between gap-8">
                           <div className="text-center md:text-left flex-1 min-w-0">
                              <div className="text-6xl sm:text-7xl font-black text-gray-900 tracking-tighter leading-none mb-2">
                                {formatTicketNum(servingTicket.number)}
                              </div>
                              <div className="text-xl sm:text-2xl font-bold text-indigo-600 truncate">{servingTicket.name}</div>
                              
                              {servingTicket.suspensionCount && servingTicket.suspensionCount > 0 ? (
                                <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-yellow-50 text-yellow-700 border border-yellow-100">
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                  Suspended {servingTicket.suspensionCount} time(s)
                                </div>
                              ) : null}
                           </div>

                           <div className="flex flex-col gap-3 w-full md:w-48 shrink-0">
                              <Button onClick={handleDone} isLoading={loadingAction} className="w-full h-12 text-lg shadow-lg shadow-indigo-200">
                                Done
                              </Button>
                              <div className="grid grid-cols-2 gap-3">
                                <Button onClick={handleSuspend} isLoading={loadingAction} className="w-full bg-orange-100 text-orange-700 hover:bg-orange-200 border-transparent">
                                  Suspend
                                </Button>
                                <Button onClick={() => updateTicket(servingTicket.id, TicketStatus.CANCELLED)} className="w-full bg-red-50 text-red-600 hover:bg-red-100 border-transparent">
                                  Cancel
                                </Button>
                              </div>
                           </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4 text-gray-400">
                             <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>
                          </div>
                          <h3 className="text-lg font-medium text-gray-900">No active customer</h3>
                          <p className="text-gray-500 text-sm mt-1 max-w-xs">Call the next person from the waiting list to start serving.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* WAITING LIST */}
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col">
                    <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                      <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">Waiting Line</h2>
                      <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-2.5 py-0.5 rounded-full">{waitingTickets.length}</span>
                    </div>
                    
                    {waitingTickets.length === 0 ? (
                      <div className="p-12 text-center text-gray-400">
                        <p className="italic">The queue is currently empty.</p>
                      </div>
                    ) : (
                      <>
                        {/* Desktop Table View */}
                        <div className="hidden sm:block overflow-x-auto">
                           <table className="min-w-full divide-y divide-gray-100">
                             <thead className="bg-gray-50">
                               <tr>
                                 <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">#</th>
                                 <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                                 <th className="px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                               </tr>
                             </thead>
                             <tbody className="bg-white divide-y divide-gray-100">
                               {waitingTickets.map((t) => (
                                 <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-bold text-gray-900 bg-gray-100 px-2 py-1 rounded">{formatTicketNum(t.number)}</span>
                                            {t.suspensionCount ? <span className="w-2 h-2 rounded-full bg-yellow-400" title={`Suspended ${t.suspensionCount}x`}></span> : null}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="text-sm font-medium text-gray-900">{t.name}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                        <div className="flex justify-end gap-2">
                                            <button 
                                                onClick={() => updateTicket(t.id, TicketStatus.SERVING)}
                                                disabled={!!servingTicket} 
                                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${!!servingTicket ? 'bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed' : 'bg-indigo-50 text-indigo-700 border-indigo-100 hover:bg-indigo-100'}`}
                                            >
                                                Call Now
                                            </button>
                                            <button 
                                                onClick={() => updateTicket(t.id, TicketStatus.CANCELLED)}
                                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                            </button>
                                        </div>
                                    </td>
                                 </tr>
                               ))}
                             </tbody>
                           </table>
                        </div>

                        {/* Mobile List View */}
                        <div className="sm:hidden divide-y divide-gray-100">
                           {waitingTickets.map((t) => (
                               <div key={t.id} className="p-4 flex items-center justify-between hover:bg-gray-50 active:bg-gray-100 transition-colors">
                                   <div className="flex items-center gap-4 min-w-0">
                                       <div className="flex-shrink-0 bg-gray-100 rounded-lg w-12 h-12 flex items-center justify-center font-bold text-gray-800 border border-gray-200">
                                            {formatTicketNum(t.number)}
                                       </div>
                                       <div className="min-w-0">
                                           <h4 className="text-sm font-bold text-gray-900 truncate">{t.name}</h4>
                                           <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                                               {t.suspensionCount ? <span className="text-yellow-600 font-medium px-1.5 bg-yellow-50 rounded">Suspended</span> : null}
                                           </div>
                                       </div>
                                   </div>
                                   <div className="flex items-center gap-2">
                                       <button 
                                            onClick={() => updateTicket(t.id, TicketStatus.SERVING)}
                                            disabled={!!servingTicket}
                                            className={`p-2 rounded-full shadow-sm ${!!servingTicket ? 'bg-gray-100 text-gray-400' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}
                                       >
                                           <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                                       </button>
                                       <button 
                                            onClick={() => updateTicket(t.id, TicketStatus.CANCELLED)}
                                            className="p-2 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50"
                                       >
                                           <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                       </button>
                                   </div>
                               </div>
                           ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* RIGHT COLUMN: Statistics */}
                <div className="xl:col-span-4 space-y-6">
                   {/* Charts Panel */}
                   <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col h-[300px]">
                      <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">Live Activity</h3>
                      <div className="flex-1 -ml-2">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={chartData}>
                            <defs>
                              <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.8}/>
                                <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={12} tick={{fill: '#9ca3af'}} />
                            <YAxis axisLine={false} tickLine={false} fontSize={12} tick={{fill: '#9ca3af'}} />
                            <Tooltip 
                                cursor={{stroke: '#e5e7eb', strokeWidth: 1}} 
                                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)', padding: '12px' }} 
                            />
                            <Area type="monotone" dataKey="count" stroke="#4f46e5" strokeWidth={3} fillOpacity={1} fill="url(#colorCount)" animationDuration={1000} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                   </div>

                   {/* Quick Stats Grid */}
                   <div className="grid grid-cols-2 gap-4">
                        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center text-center">
                           <div className="text-3xl font-black text-gray-900 mb-1">{completedTickets.length}</div>
                           <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Served</div>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between px-8">
                           <div className="text-left">
                               <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Removed</div>
                               <div className="text-2xl font-black text-gray-900">{cancelledTickets.length}</div>
                           </div>
                           <div className="h-10 w-10 bg-red-50 rounded-full flex items-center justify-center text-red-400">
                               <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"></path></svg>
                           </div>
                        </div>
                   </div>
                </div>
              </div>
            </main>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 bg-gray-50/50">
             <button onClick={() => setIsMobileMenuOpen(true)} className="lg:hidden absolute top-4 left-4 p-2 text-gray-400 hover:text-gray-600 transition-colors">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
             </button>
             <div className="w-20 h-20 bg-white rounded-3xl shadow-sm flex items-center justify-center mb-6 animate-bounce border border-gray-100">
                <svg className="w-10 h-10 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
             </div>
             <h2 className="text-2xl font-bold text-gray-900 mb-2 text-center">No Queue Selected</h2>
             <p className="text-gray-500 text-center max-w-md">Open the menu to select an existing queue or create a new one to start managing your flow.</p>
             <button onClick={() => setIsMobileMenuOpen(true)} className="mt-8 lg:hidden px-6 py-3 bg-indigo-600 text-white rounded-xl font-medium shadow-lg shadow-indigo-200">
                 Open Menu
             </button>
          </div>
        )}
      </div>

      {/* Create Queue Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 m-4 transform transition-all scale-100">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-gray-900">Create New Queue</h2>
                <button onClick={() => setShowCreateModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
            </div>
            <form onSubmit={handleCreateQueue} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Queue Name</label>
                <input 
                  type="text" 
                  required
                  value={newQueueName}
                  onChange={(e) => setNewQueueName(e.target.value)}
                  className="block w-full rounded-xl border-gray-200 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 bg-gray-50 py-3 px-4 transition-colors"
                  placeholder="e.g. Main Counter"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Description</label>
                <textarea 
                  value={newQueueDesc}
                  onChange={(e) => setNewQueueDesc(e.target.value)}
                  className="block w-full rounded-xl border-gray-200 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 bg-gray-50 py-3 px-4 transition-colors"
                  placeholder="What is this queue for?"
                  rows={3}
                />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)} className="rounded-xl border-none bg-gray-100 hover:bg-gray-200 text-gray-600">Cancel</Button>
                <Button type="submit" className="rounded-xl px-6 bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-200">Create Queue</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};