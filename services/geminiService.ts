import { GoogleGenAI, Type } from "@google/genai";
import { Queue, Ticket, TicketStatus } from "../types";

const getAIClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    console.warn("API Key not found in environment variables");
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

export const QueueAI = {
  /**
   * Analyzes the current queue state and provides insights for the admin.
   */
  analyzeQueue: async (queue: Queue, tickets: Ticket[]) => {
    const ai = getAIClient();
    if (!ai) return "AI Configuration Missing";

    const waitingCount = tickets.filter(t => t.status === TicketStatus.WAITING).length;
    const completedCount = tickets.filter(t => t.status === TicketStatus.COMPLETED).length;
    
    // Calculate actual average wait if possible
    let actualAvgWait = 0;
    const completedTickets = tickets.filter(t => t.status === TicketStatus.COMPLETED && t.joinedAt && t.servedAt);
    if (completedTickets.length > 0) {
        const totalWait = completedTickets.reduce((acc, t) => acc + ((t.servedAt! - t.joinedAt) / 60000), 0);
        actualAvgWait = Math.round(totalWait / completedTickets.length);
    }

    const prompt = `
      You are a Queue Management Expert.
      Analyze this queue data:
      - Queue Name: ${queue.name}
      - Description: ${queue.description}
      - Currently Waiting: ${waitingCount} people
      - Total Served Today: ${completedCount} people
      - Calculated Average Wait Time: ${actualAvgWait} minutes
      
      Provide a short, helpful summary (max 3 sentences) for the admin about the queue's health and one actionable suggestion if it's busy.
      Format: Plain text.
    `;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });
      return response.text;
    } catch (error) {
      console.error("AI Error", error);
      return "Unable to analyze queue at this moment.";
    }
  },

  /**
   * A helper for public users to ask questions about the queue.
   */
  askAssistant: async (queue: Queue, tickets: Ticket[], userQuestion: string, ticket?: Ticket) => {
    const ai = getAIClient();
    if (!ai) return "I'm sorry, I can't connect to the AI right now.";

    let context = "";
    if (ticket) {
      const waitingTickets = tickets.filter(t => t.status === TicketStatus.WAITING && t.number < ticket.number);
      const peopleAhead = waitingTickets.length;
      const estWait = peopleAhead * queue.averageServiceTimeMinutes;
      context = `
        - User Ticket: #${ticket.number} (${ticket.name})
        - People ahead of this user: ${peopleAhead}
        - Estimated wait time for this user: approx ${estWait} minutes.
      `;
    } else {
      const waitingCount = tickets.filter(t => t.status === TicketStatus.WAITING).length;
      context = `
        - User has NOT joined the queue yet.
        - Total people waiting: ${waitingCount}
        - Average Service Time per person: ${queue.averageServiceTimeMinutes} minutes.
      `;
    }

    const prompt = `
      You are a friendly Queue Assistant for "${queue.name}".
      
      Context:
      ${context}
      - Queue Description: ${queue.description}
      
      User Question: "${userQuestion}"
      
      Answer the user politely and concisely.
    `;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });
      return response.text;
    } catch (error) {
      console.error("AI Error", error);
      return "I'm having trouble thinking right now. Please ask the staff.";
    }
  }
};