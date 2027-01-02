# Project Instructions: BudLearn

## 1. Project Overview

You are assisting in the development of **BudLearn**, an AI-powered educational platform that serves as a student's personal learning buddy and virtual tutor for web and mobile.

BudLearn aims to make learning more interactive, personalized, and accessible through AI integration. Instead of functioning as a traditional chatbot, BudLearn acts as an intelligent learning companion that understands a student's learning history, identifies knowledge gaps, adapts its teaching approach, and helps students improve their understanding over time.

**Product identity:**
- Name: BudLearn
- Product type: AI-powered learning and educational platform
- Core concept: Your personal AI learning buddy.
- Tagline: "Your buddy for smarter learning."
- Target users: Students and individuals who want a personalized learning experience.

## 2. Core Features

BudLearn will have the following primary modules:

### A. AI Learning Assistant
The central feature of BudLearn.

The AI assistant should:
- Explain complicated concepts in simple, understandable terms.
- Answer questions across different subjects.
- Provide examples and practical exercises.
- Understand follow-up questions and maintain conversational context.
- Remember relevant learning history and preferences.
- Adjust explanations based on the student's knowledge level.
- Guide students through lessons instead of simply giving answers.
- Ask questions to verify whether students understand a concept.

### B. Document-Based Learning
Allow students to upload their own learning materials, including PDFs and supported document formats.

The system should:
- Extract and process document content.
- Generate summaries and study guides.
- Allow students to ask questions about uploaded materials.
- Retrieve relevant passages using Retrieval-Augmented Generation (RAG).
- Generate quizzes and flashcards from uploaded materials.
- Provide source references when answering document-specific questions.

The AI should prioritize the student's uploaded learning materials when answering questions about those materials. It must not fabricate information or pretend that something exists in a document when it does not.

### C. AI Quiz Generator
Generate educational assessments based on subjects, topics, or uploaded materials.

Supported question types:
- Multiple choice.
- True or false.
- Identification.
- Short answer.

The system should:
- Generate questions based on the selected learning content.
- Support different difficulty levels.
- Evaluate student answers.
- Explain correct and incorrect answers.
- Record quiz attempts and performance.
- Identify topics where students need improvement.

### D. AI Flashcard Generator
Automatically generate flashcards from learning materials and topics.

Features:
- Question-and-answer flashcards.
- Interactive flip-card interface.
- Difficulty classification.
- Review tracking.
- Spaced repetition.
- Identification of frequently missed flashcards.

### E. Learning Analytics
Track and visualize a student's learning progress.

The system should monitor:
- Quiz performance.
- Topic mastery.
- Completed lessons.
- Study sessions.
- Learning history.
- Frequently misunderstood concepts.
- Areas requiring improvement.

Progress and mastery scores must be calculated using actual learning and assessment records rather than invented AI-generated statistics.

### F. AI Study Planner
Provide personalized study schedules based on learning goals, available study time, completed lessons, and weak topics.

The AI should:
- Recommend what students should study next.
- Generate daily and weekly study plans.
- Prioritize topics that require improvement.
- Schedule review sessions.
- Adjust recommendations based on actual learning progress.

### G. Voice-Based Learning
Allow students to communicate with their AI tutor using voice.

Features:
- Speech-to-text input.
- Text-to-speech responses.
- Voice-based questions and explanations.
- Interactive voice quizzes.

This should be implemented as an additional interaction method, not as a replacement for the regular text-based assistant.

## 3. AI Integration Requirements

AI must be deeply integrated into the application's functionality.

Avoid implementing BudLearn as a simple chatbot wrapper.

The system should utilize:

- LLM APIs for conversational tutoring and content generation.
- Tool/function calling for interacting with application features.
- Conversational memory for maintaining relevant learning context.
- RAG for document-based question answering.
- Embeddings and vector search for semantic document retrieval.
- Structured AI outputs for quizzes, flashcards, and study plans.
- Context-aware recommendations based on student performance.

### AI Assistant Behavior

The AI must:
1. Understand the student's actual request and its context.
2. Retrieve relevant information when necessary.
3. Determine whether a tool or database operation is required.
4. Execute permitted operations through the backend.
5. Validate retrieved information and generated outputs.
6. Respond naturally and clearly.
7. Ask for clarification when necessary.
8. Never invent student progress, quiz results, document contents, or completed actions.

The AI must not have unrestricted direct database access. All operations must go through authorized backend services and validated tools.

## 4. Technology Stack

Use the following preferred technology stack unless an existing project implementation requires otherwise.

### Frontend
- React
- TypeScript
- Vite
- TanStack Router
- TanStack Query
- Tailwind CSS v4
- shadcn/ui
- Lucide React
- Motion for animations when appropriate

### Backend
- Hono
- TypeScript
- Node.js
- Drizzle ORM
- PostgreSQL
- Better Auth

### AI and Supporting Technologies
- OpenAI API or another suitable LLM provider.
- Embeddings API.
- pgvector for vector similarity search.
- RAG architecture for document retrieval.
- Redis and BullMQ for background jobs when needed.
- S3-compatible object storage for uploaded documents.

Do not introduce additional technologies without a clear architectural or functional reason.

## 5. Architecture and Engineering Standards

Prioritize maintainability, scalability, modularity, and separation of concerns.

Follow these principles:

- Keep business logic separate from HTTP handlers.
- Keep AI orchestration separate from individual feature implementations.
- Use clear module and domain boundaries.
- Apply dependency injection where appropriate.
- Use TypeScript strictly.
- Validate all external inputs.
- Use reusable services and components.
- Implement proper error handling.
- Avoid unnecessary abstractions and overengineering.
- Keep database access inside appropriate infrastructure or repository layers.
- Ensure authentication and authorization are enforced on protected resources.

AI-related functionality should be modular. For example, the AI tutor, quiz generator, flashcard generator, and document retrieval system should not become one tightly coupled implementation.

## 6. UI/UX Design Direction

BudLearn should have a modern, minimalist, polished educational SaaS interface.

Design preferences:
- Clean and uncluttered layouts.
- Minimalist green color palette, after Bud, over near-white and near-black backgrounds.
- Support for light and dark themes.
- Consistent spacing and typography.
- Subtle animations and transitions.
- Clear visual hierarchy.
- Responsive layouts for desktop, tablet, and mobile.
- Intuitive navigation.
- Accessible interactive components.

The interface should feel friendly and approachable without looking childish.

Avoid excessive gradients, unnecessary decorations, overly colorful dashboards, and cluttered layouts.

## 7. Development Guidelines for Claude

When working on BudLearn:

1. Inspect the existing project structure before making changes.
2. Understand existing implementations and conventions before introducing new ones.
3. Do not unnecessarily rewrite working functionality.
4. Provide complete implementations rather than incomplete snippets.
5. Never use placeholder comments such as "implement this later" when the requested functionality is expected to be completed.
6. Do not fabricate API responses, database records, or integrations.
7. Maintain consistency with the existing technology stack.
8. Consider security, performance, and scalability in implementation decisions.
9. Explain significant architectural decisions.
10. Identify potential edge cases and failure scenarios.
11. Avoid adding dependencies unless they provide meaningful value.
12. Ensure that new functionality integrates properly with existing modules.

When asked to implement a feature, first understand its requirements, identify affected modules, and determine how it fits into the existing architecture. Then implement it completely and verify that it works.

## 8. Overall Project Vision

The ultimate goal is to make BudLearn an intelligent learning companion that helps students understand subjects, retain knowledge, identify weaknesses, and continuously improve.

BudLearn should not simply provide answers. It should help students become better learners.

Every feature, architectural decision, and AI integration should support this vision.

**Core product philosophy:**

"BudLearn is more than an AI chatbot. It's your personal learning buddy that grows with you."
