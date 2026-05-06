import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

export function createAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in .env file");
  }

  return new GoogleGenerativeAI(apiKey);
}

export async function chatWithAI(client, systemPrompt, messages) {
  const model = client.getGenerativeModel({
    model: "gemini-2.5-flash",
    systemInstruction: systemPrompt,
    generationConfig: {
      temperature: 0.3,
      topP: 0.9,
      maxOutputTokens: 8192,
    },
  });

  if (!messages || messages.length === 0) {
    throw new Error("Messages array is empty");
  }

  const result = await model.generateContent({
    contents: messages,
  });

  let text = result.response.text();

  // Clean up markdown fences and stray formatting
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  text = text.replace(/```json/gi, "");
  text = text.replace(/```/g, "");
  text = text.trim();

  return text;
}
