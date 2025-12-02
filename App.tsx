import React, { useState, useEffect } from 'react';
import { ViewState, User } from './types';
import { AdminView } from './components/AdminView';
import { PublicView } from './components/PublicView';
import { auth } from './services/firebase';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  onAuthStateChanged, 
  signOut, 
  updateProfile
} from 'firebase/auth';
import { Button } from './components/Button';

const App: React.FC = () => {
  const [view, setView] = useState<ViewState>('LANDING');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  
  // Auth Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Listen to auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const user: User = {
          id: firebaseUser.uid,
          email: firebaseUser.email || '',
          name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Admin'
        };
        setCurrentUser(user);
        // If we were on Auth page, go to Dashboard
        if (view === 'ADMIN_AUTH') {
            setView('ADMIN_DASHBOARD');
        }
      } else {
        setCurrentUser(null);
        if (view === 'ADMIN_DASHBOARD') {
            setView('LANDING');
        }
      }
    });
    return () => unsubscribe();
  }, [view]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    try {
        if (isSignUp) {
            // Validation
            if (password.length < 8) {
                throw new Error("Password must be at least 8 characters long.");
            }
            if (!/\d/.test(password)) {
                throw new Error("Password must contain at least one number.");
            }
            if (password !== confirmPassword) {
                throw new Error("Passwords do not match.");
            }
            if (!fullName.trim()) {
                throw new Error("Please enter your full name.");
            }

            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            // Update profile name
            await updateProfile(userCredential.user, {
                displayName: fullName
            });
        } else {
            await signInWithEmailAndPassword(auth, email, password);
        }
        // Redirect handled by onAuthStateChanged
    } catch (err: any) {
        console.error(err);
        let msg = err.message || "Authentication failed.";
        
        // Clean up Firebase error codes for user display
        if (err.code === 'auth/invalid-credential') msg = "Invalid email or password.";
        if (err.code === 'auth/email-already-in-use') msg = "Email already in use.";
        if (err.code === 'auth/weak-password') msg = "Password should be at least 6 characters.";
        
        setAuthError(msg);
    } finally {
        setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
      await signOut(auth);
      setView('LANDING');
  };

  const renderContent = () => {
    switch (view) {
      case 'LANDING':
        return (
          <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex flex-col">
            <header className="py-6 px-4 sm:px-6 lg:px-8">
               <div className="max-w-7xl mx-auto flex items-center justify-between">
                 <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('LANDING')}>
                    <div className="bg-indigo-600 text-white p-2 rounded-lg shadow-sm">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
                    </div>
                    <span className="text-xl font-bold text-gray-900 tracking-tight">Nomos</span>
                 </div>
                 <nav className="flex items-center gap-4 sm:gap-6">
                   <button onClick={() => setView('ABOUT_US')} className="text-sm font-medium text-gray-600 hover:text-indigo-600 transition-colors">
                      About Us
                   </button>
                   {currentUser && (
                     <button onClick={() => setView('ADMIN_DASHBOARD')} className="text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors">
                        Dashboard
                     </button>
                   )}
                 </nav>
               </div>
            </header>

            <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 pb-12">
              <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
                 <div className="inline-flex items-center gap-2 bg-white border border-indigo-100 rounded-full px-4 py-1.5 shadow-sm mb-6">
                    <span className="flex h-2 w-2 rounded-full bg-indigo-500"></span>
                    <span className="text-xs font-semibold text-indigo-800 uppercase tracking-wide">Queue Management System</span>
                 </div>
                 <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-gray-900 tracking-tight mb-6 leading-tight">
                    Queuing made <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600">simple</span>.
                 </h1>
                 <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto leading-relaxed">
                    Nomos helps businesses manage lines efficiently and lets customers wait from anywhere.
                 </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6 w-full max-w-4xl animate-in fade-in slide-in-from-bottom-8 duration-700 delay-150">
                 {/* Join Queue Card */}
                 <button 
                    onClick={() => setView('PUBLIC_JOIN')}
                    className="group relative bg-white rounded-3xl p-8 text-left shadow-xl shadow-indigo-100/50 hover:shadow-2xl hover:shadow-indigo-200/50 border border-gray-100 transition-all duration-300 transform hover:-translate-y-1 overflow-hidden"
                 >
                    <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
                        <svg className="w-32 h-32" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/></svg>
                    </div>
                    <div className="relative z-10">
                        <div className="w-14 h-14 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 mb-6 group-hover:scale-110 transition-transform duration-300">
                           <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
                        </div>
                        <h2 className="text-2xl font-bold text-gray-900 mb-2 group-hover:text-indigo-600 transition-colors">Join a Queue</h2>
                        <p className="text-gray-500 mb-6">Enter a code to join a waiting list and track your spot in real-time.</p>
                        <span className="inline-flex items-center text-indigo-600 font-semibold group-hover:gap-2 transition-all">
                            Get Started <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8l4 4m0 0l-4 4m4-4H3"></path></svg>
                        </span>
                    </div>
                 </button>

                 {/* Create Queue Card */}
                 <button 
                    onClick={() => setView(currentUser ? 'ADMIN_DASHBOARD' : 'ADMIN_AUTH')}
                    className="group relative bg-indigo-600 rounded-3xl p-8 text-left shadow-xl shadow-indigo-600/20 hover:shadow-2xl hover:shadow-indigo-600/30 border border-indigo-500 transition-all duration-300 transform hover:-translate-y-1 overflow-hidden"
                 >
                    <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-opacity text-white">
                        <svg className="w-32 h-32" fill="currentColor" viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
                    </div>
                    <div className="relative z-10">
                        <div className="w-14 h-14 bg-indigo-500/50 rounded-2xl flex items-center justify-center text-white mb-6 group-hover:scale-110 transition-transform duration-300 backdrop-blur-sm border border-indigo-400/30">
                           <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path></svg>
                        </div>
                        <h2 className="text-2xl font-bold text-white mb-2">Create a Queue</h2>
                        <p className="text-indigo-100 mb-6">Set up a new queue for your business and manage it efficiently.</p>
                        <span className="inline-flex items-center text-white font-semibold group-hover:gap-2 transition-all">
                            Manage Now <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 8l4 4m0 0l-4 4m4-4H3"></path></svg>
                        </span>
                    </div>
                 </button>
              </div>
            </main>
            
            <footer className="py-8 text-center text-gray-400 text-sm bg-white/50 backdrop-blur-sm border-t border-gray-100">
                <p>&copy; 2024 Nomos by VICAS.</p>
            </footer>
          </div>
        );

      case 'ABOUT_US':
        return (
          <div className="min-h-screen bg-white flex flex-col">
            <header className="py-6 px-4 sm:px-6 lg:px-8 border-b border-gray-100">
               <div className="max-w-7xl mx-auto flex items-center justify-between">
                 <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('LANDING')}>
                    <div className="bg-indigo-600 text-white p-2 rounded-lg">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    </div>
                    <span className="text-xl font-bold text-gray-900 tracking-tight">Nomos</span>
                 </div>
                 <button onClick={() => setView('LANDING')} className="text-sm font-medium text-gray-500 hover:text-indigo-600 transition-colors">
                    Back to Home
                 </button>
               </div>
            </header>

            <main className="flex-1 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
               <h1 className="text-4xl font-extrabold text-gray-900 mb-8">About Us</h1>
               
               <div className="prose prose-indigo max-w-none space-y-8 text-gray-600 leading-relaxed">
                  <p className="text-xl text-gray-800 font-medium">
                     Welcome to <span className="text-indigo-600">Nomos</span>, the intelligent queue management solution designed to respect your time.
                  </p>
                  
                  <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-3">Who We Are</h2>
                      <p>
                        Nomos is created by <span className="font-bold text-gray-900">VICAS</span>, a technology company dedicated to solving everyday inefficiencies through smart, scalable software. At VICAS, we believe that technology should work for people, not the other way around.
                      </p>
                  </div>

                  <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-3">Our Mission</h2>
                      <p>
                        Nobody likes waiting in line. It’s stressful, time-consuming, and inefficient. Our mission with Nomos is simple: to eliminate the "waiting" from the waiting room. By leveraging real-time data, we empower businesses to serve customers better and help individuals reclaim their valuable time.
                      </p>
                  </div>

                  <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-3">Powered by Innovation</h2>
                      <p>
                        Nomos utilizes advanced real-time synchronization technology to provide accurate queue tracking and instant updates, ensuring you are always in the loop without needing to stand in line.
                      </p>
                  </div>

                  <div className="bg-gray-50 p-6 rounded-xl border border-gray-100 mt-8">
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Get in Touch</h2>
                      <p className="mb-6">
                        We'd love to hear from you. For inquiries, support, or feedback, please contact us at:
                      </p>
                      <div className="flex flex-col space-y-4">
                          <div className="flex items-center gap-3 text-gray-700">
                             <div className="bg-indigo-100 p-2.5 rounded-full text-indigo-600 flex-shrink-0">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                             </div>
                             <a href="mailto:vicas.info@proton.me" className="hover:text-indigo-600 font-medium transition-colors">vicas.info@proton.me</a>
                          </div>
                          <div className="flex items-center gap-3 text-gray-700">
                             <div className="bg-green-100 p-2.5 rounded-full text-green-600 flex-shrink-0">
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-8.625-2.03-9.613-.272-.988-.472-1.488-.747-1.127-.275.361-1.074 1.362-1.316 1.636-.242.275-.485.31-.782.161-.297-.149-1.255-4.632-2.381-6.61-.149-.258-.289-.379-.607-.577-.318-.198-.921-.767-.921-1.353-.001-.585.539-1.435.918-1.435.379 0 .684.001.782.261.099.259.664 1.638.762 1.884.099.246.066.495-.066.743-.132.248-.264.33-.528.528-.264.198-.462.43-.198.892.264.462 1.156 1.884 2.478 3.064 1.322 1.18 2.645 1.571 3.107 1.819.462.248.727.215.992-.099.264-.314 1.058-1.239 1.355-1.666.297-.428.628-.363 1.058-.198.43.165 2.677 1.258 3.141 1.489.462.231.793.363.925.561.132.198.132 1.156-.33 2.148z"/></svg>
                             </div>
                             <span className="font-medium text-gray-700">WhatsApp: 08166068997</span>
                          </div>
                      </div>
                  </div>
               </div>

               <div className="mt-12 pt-8 border-t border-gray-200">
                  <p className="text-gray-500 italic">
                      Built with ❤️ by the VICAS Team.
                  </p>
               </div>
            </main>
             
            <footer className="py-6 text-center text-gray-400 text-sm">
                &copy; 2024 Nomos by VICAS.
            </footer>
          </div>
        );

      case 'ADMIN_AUTH':
         return (
             <div className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden bg-white">
                 {/* Animated Background Blobs */}
                 <div className="absolute inset-0 z-0 overflow-hidden bg-slate-50">
                     <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-200 rounded-full mix-blend-multiply filter blur-3xl opacity-40 animate-pulse"></div>
                     <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-indigo-200 rounded-full mix-blend-multiply filter blur-3xl opacity-40 animate-pulse delay-700"></div>
                     <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-pink-200 rounded-full mix-blend-multiply filter blur-3xl opacity-40 animate-pulse delay-1000"></div>
                 </div>

                 {/* Glassmorphism Card */}
                 <div className="relative z-10 bg-white/70 backdrop-blur-xl border border-white/40 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] max-w-md w-full p-8 animate-in fade-in zoom-in duration-500">
                     <div className="text-center mb-10">
                         <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-tr from-indigo-500 to-purple-600 rounded-2xl shadow-lg mb-6 transform transition hover:scale-105">
                             <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                         </div>
                         <h2 className="text-3xl font-bold text-gray-900 tracking-tight">{isSignUp ? 'Join Nomos' : 'Welcome Back'}</h2>
                         <p className="text-gray-500 mt-2 text-sm">{isSignUp ? 'Start managing queues intelligently.' : 'Sign in to access your dashboard.'}</p>
                     </div>

                     <form onSubmit={handleAuth} className="space-y-5">
                         {isSignUp && (
                            <div className="relative group">
                                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Full Name</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <svg className="h-5 w-5 text-indigo-300 group-focus-within:text-indigo-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                        </svg>
                                    </div>
                                    <input 
                                        type="text" 
                                        required
                                        value={fullName}
                                        onChange={(e) => setFullName(e.target.value)}
                                        placeholder="John Doe"
                                        className="block w-full pl-10 pr-3 py-3 border-transparent bg-indigo-50/50 text-gray-900 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all duration-200 sm:text-sm placeholder-gray-400"
                                    />
                                </div>
                            </div>
                         )}
                         
                         <div className="relative group">
                             <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Email Address</label>
                             <div className="relative">
                                 <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                     <svg className="h-5 w-5 text-indigo-300 group-focus-within:text-indigo-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
                                     </svg>
                                 </div>
                                 <input 
                                    type="email" 
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="name@company.com"
                                    className="block w-full pl-10 pr-3 py-3 border-transparent bg-indigo-50/50 text-gray-900 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all duration-200 sm:text-sm placeholder-gray-400"
                                 />
                             </div>
                         </div>

                         <div className="relative group">
                             <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Password</label>
                             <div className="relative">
                                 <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                     <svg className="h-5 w-5 text-indigo-300 group-focus-within:text-indigo-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                     </svg>
                                 </div>
                                 <input 
                                    type="password" 
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    minLength={6}
                                    placeholder={isSignUp ? "8+ chars, 1 number" : "••••••••"}
                                    className="block w-full pl-10 pr-3 py-3 border-transparent bg-indigo-50/50 text-gray-900 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all duration-200 sm:text-sm placeholder-gray-400"
                                 />
                             </div>
                         </div>

                         {isSignUp && (
                             <div className="relative group">
                                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Confirm Password</label>
                                <div className="relative">
                                     <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                         <svg className="h-5 w-5 text-indigo-300 group-focus-within:text-indigo-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                         </svg>
                                     </div>
                                    <input 
                                        type="password" 
                                        required
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="block w-full pl-10 pr-3 py-3 border-transparent bg-indigo-50/50 text-gray-900 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all duration-200 sm:text-sm placeholder-gray-400"
                                    />
                                </div>
                             </div>
                         )}
                         
                         {authError && (
                             <div className="rounded-xl bg-red-50 p-3 flex items-start">
                                 <svg className="w-5 h-5 text-red-400 mr-2 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                 </svg>
                                 <span className="text-sm text-red-600 font-medium">{authError}</span>
                             </div>
                         )}

                         <Button 
                            type="submit" 
                            className="w-full py-3.5 text-base font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 transform transition hover:scale-[1.02] shadow-lg rounded-xl"
                            isLoading={authLoading}
                         >
                             {isSignUp ? 'Create Account' : 'Sign In'}
                         </Button>
                     </form>

                     <div className="mt-8 text-center">
                         <button onClick={() => { setIsSignUp(!isSignUp); setAuthError(''); }} className="text-sm text-gray-600 hover:text-indigo-600 font-medium transition-colors">
                             {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
                         </button>
                         <div className="mt-6 pt-6 border-t border-gray-100">
                             <button onClick={() => setView('LANDING')} className="inline-flex items-center text-sm text-gray-400 hover:text-gray-600 transition-colors">
                                 <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                                 Back to Home
                             </button>
                         </div>
                     </div>
                 </div>
             </div>
         );

      case 'ADMIN_DASHBOARD':
        return currentUser ? (
          <AdminView 
            user={currentUser} 
            onLogout={handleLogout} 
          />
        ) : null;

      case 'PUBLIC_JOIN':
      case 'PUBLIC_QUEUE':
        return <PublicView onBack={() => setView('LANDING')} />;

      default:
        return <div>Unknown View</div>;
    }
  };

  return renderContent();
};

export default App;