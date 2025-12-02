import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCmwFy7T3_ufOyDAEOzu9bjZi8RU-yXZs8",
  authDomain: "nomos-queue.firebaseapp.com",
  projectId: "nomos-queue",
  storageBucket: "nomos-queue.firebasestorage.app",
  messagingSenderId: "386410902086",
  appId: "1:386410902086:web:454eb4e5d8310983b91047",
  measurementId: "G-QST8X0JQDQ"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);