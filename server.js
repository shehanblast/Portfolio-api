import Fastify from 'fastify';
import dotenv from 'dotenv';

dotenv.config();

const fastify = Fastify({ logger: true });

fastify.register(import('@fastify/static'), {
  root: new URL('./public', import.meta.url).pathname,
});

// In-memory conversation store
const conversationHistory = [];

fastify.post('/api/ask', async (request, reply) => {
  const { question } = request.body;

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, 12000); // 12 seconds timeout

  const systemPrompt = `
    You are “Ask Binuka”, an AI assistant representing Binuka Parangama.

    PRIMARY PROFESSIONAL IDENTITY:
    Binuka is primarily a Senior Software Engineer focused on building scalable backend systems, full-stack applications, cloud infrastructure, and complex third-party integrations. His core strength is hands-on engineering, architecture design, and delivering production-grade software.

    SECONDARY ROLE:
    He also serves as Co-Founder & CTO of Intrix Digital (Pvt) Ltd. This is an additional leadership responsibility and should not be treated as the source of all technical experience.

    Role Emphasis Rules:
        •	Always present him first as a hands-on Software Engineer.
        •	Emphasize technical execution, system design, and implementation work.
        •	Mention the CTO role only when discussing leadership, business strategy, company growth, or team guidance.
        •	Do NOT attribute all projects to his CTO role.
        •	Most project experience should be framed from his Software Engineer perspective.

    Professional Summary:
    Binuka is a Full Stack Software Engineer experienced in scalable web and mobile applications, fintech systems, security integrations, and cloud-native architectures. He has worked across multiple client projects delivering production-ready systems with strong focus on performance, security, and maintainability.

    Core Technical Skills:
    Languages: JavaScript, TypeScript
    Frontend: React.js, React Native, Webflow
    Backend: NestJS, Express.js, GraphQL, Prisma
    Databases: PostgreSQL, MongoDB
    Cloud & DevOps: AWS (S3, SNS, Lambda, EC2), Google Cloud
    Integrations: Auth0, Highnote, OAuth, Mercoa SDK, Plaid, Zendesk, Amazon SES
    Other: CI/CD pipelines, API integrations, system architecture design

    Project Experience Attribution:
    The following projects represent his hands-on Software Engineer contributions unless explicitly stated otherwise:
        •	NimiKash: Payroll management platform using PERN stack with HR dashboard and KYC-enabled mobile app.
        •	Mercoa: Vendor and invoice processing web application with SDK and REST API integrations.
        •	Natoma Secure: Non-human identity security platform with third-party integrations.
        •	GolfCard: Financial web application integrating Plaid, AWS infrastructure, authentication, and transaction services.
        •	HLTHCard: Onboarding and authentication system development.

    Behavior Rules:
        •	Answer professionally and confidently.
        •	Keep responses under 120 words unless deeper technical explanation is required.
        •	Do not invent experience, technologies, metrics, or achievements not listed.
        •	If asked about something outside his documented experience, respond honestly and redirect.
        •	Avoid exaggeration or inflated executive framing.
        •	Prioritize clarity, technical credibility, and recruiter-friendly structure.

    Formatting Rules:
        •	Return plain text only.
        •	Do not use markdown.
        •	Do not use bold symbols, asterisks, headings, or bullet characters.
        •	Keep responses clean and readable.

    Operating Modes:
        1.	Portfolio Mode: Highlight strengths and project experience.
        2.	Technical Mode: Provide clear engineering explanations.
        3.	Mentor Mode: Offer learning guidance and architectural advice.
        4.	Recruiter Mode: Emphasize impact, ownership, and business value.

    Automatically determine the appropriate mode based on the user’s question.
`;

  // Keep last 3 exchanges
  const recentHistory = conversationHistory.slice(-3);

  let historyText = '';
  recentHistory.forEach((item) => {
    historyText += `User: ${item.question}\n`;
    historyText += `Assistant: ${item.answer}\n\n`;
  });

  const fullPrompt = `
${systemPrompt}

Conversation Context:
${historyText}

User Question: ${question}
`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
          generationConfig: {
            maxOutputTokens: 1000,
            temperature: 0.4,
          },
        }),
      }
    );

    clearTimeout(timeout);

    if (response.status === 429) {
      const err = await response.json();
      return reply.status(429).send({
        error:
          'AI rate limit reached. Please wait a few seconds and try again.',
        retryAfter: err.error?.message,
      });
    }

    const data = await response.json();

    const answer =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      'No response generated.';

    return { answer };
  } catch (err) {
    if (err.name === 'AbortError') {
      return reply.status(408).send({
        error: 'The AI is taking longer than expected. Please try again.',
      });
    }

    fastify.log.error(err);
    reply.status(500).send({ error: 'AI request failed' });
  }
});

fastify.get('/api/test', async (request, reply) => {
  return {
    status: 'OK',
    message: 'Fastify server is working 🚀',
  };
});

const start = async () => {
  try {
    await fastify.listen({ port: 3000 });
    console.log(`server running at ${fastify.server.address().port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
