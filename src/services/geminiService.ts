import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export const moderateLocationSubmission = async (name: string, description: string) => {
  if (!process.env.GEMINI_API_KEY) {
    console.warn("GEMINI_API_KEY not found, skipping AI moderation (auto-approving for demo)");
    return { approved: true, reason: "No API key for moderation" };
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Moderate this food location submission for a Hai Phong Food Tour app. 
      Name: ${name}
      Description: ${description}
      
      Check if it's a valid food place and not offensive or spam.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            approved: { type: Type.BOOLEAN },
            reason: { type: Type.STRING }
          },
          required: ["approved", "reason"]
        }
      }
    });

    const result = JSON.parse(response.text);
    return result;
  } catch (error) {
    console.error("AI Moderation error:", error);
    return { approved: true, reason: "Moderation service error" };
  }
};
