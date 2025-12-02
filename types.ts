export enum TicketStatus {
  WAITING = 'WAITING',
  SERVING = 'SERVING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export interface Ticket {
  id: string;
  name: string; // User's name
  queueId: string;
  number: number; // e.g., A-101
  status: TicketStatus;
  joinedAt: number;
  servedAt?: number;
  completedAt?: number;
  suspensionCount?: number; // How many times they've been bumped
  sortOrder?: number; // For custom ordering (suspensions)
}

export interface Queue {
  id: string;
  code: string; // 6-digit public code
  name: string; // e.g. "Main Counter"
  description: string;
  ownerId: string;
  isActive: boolean;
  averageServiceTimeMinutes: number;
  currentNumber: number; // The number being served
  lastNumberAssigned: number; // The last number given out
}

export type ViewState = 
  | 'LANDING' 
  | 'ABOUT_US'
  | 'ADMIN_AUTH' 
  | 'ADMIN_DASHBOARD' 
  | 'PUBLIC_JOIN' 
  | 'PUBLIC_QUEUE';

export interface User {
  id: string;
  email: string;
  name: string;
}