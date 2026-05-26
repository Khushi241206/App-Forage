/**
 * Evaluation Dataset
 * 10 real product prompts + 10 edge cases
 */

export const REAL_PROMPTS = [
  {
    id: 'ep1',
    category: 'crm',
    prompt: 'Build a CRM with login, contacts, dashboard, role-based access, and premium plan with payments. Admins can see analytics.',
  },
  {
    id: 'ep2',
    category: 'ecommerce',
    prompt: 'Create an e-commerce platform with product listings, shopping cart, checkout with Stripe, order management, and seller dashboard.',
  },
  {
    id: 'ep3',
    category: 'saas',
    prompt: 'Build a project management SaaS like Asana. Users can create workspaces, invite team members, create tasks with deadlines, assign tasks, comment, and track progress on a kanban board.',
  },
  {
    id: 'ep4',
    category: 'blog',
    prompt: 'Create a blogging platform with user registration, post editor with markdown, categories, tags, comments, likes, and an admin panel to manage users and posts.',
  },
  {
    id: 'ep5',
    category: 'booking',
    prompt: 'Build an appointment booking system for a medical clinic. Patients book appointments with doctors, doctors manage their schedule, admins oversee everything. Email reminders sent automatically.',
  },
  {
    id: 'ep6',
    category: 'social',
    prompt: 'Create a social networking app where users create profiles, follow others, post content with images, like and comment, and see a personalized feed. Include notification system.',
  },
  {
    id: 'ep7',
    category: 'analytics',
    prompt: 'Build an analytics dashboard for marketing teams. Import CSV data, visualize metrics with charts, set KPI targets, generate weekly reports, and share dashboards with stakeholders.',
  },
  {
    id: 'ep8',
    category: 'marketplace',
    prompt: 'Create a freelancer marketplace where clients post jobs, freelancers apply, both parties chat, payments held in escrow, ratings after completion. Platform takes 10% commission.',
  },
  {
    id: 'ep9',
    category: 'hr',
    prompt: 'Build an HR management system with employee onboarding, leave management, performance reviews, payroll tracking, org chart, and document storage.',
  },
  {
    id: 'ep10',
    category: 'lms',
    prompt: 'Create a learning management system where instructors publish video courses, students enroll and track progress, quizzes auto-graded, certificates issued on completion, and subscription billing.',
  },
];

export const EDGE_CASES = [
  {
    id: 'ec1',
    category: 'vague',
    description: 'Extremely vague prompt',
    prompt: 'Make me an app.',
    expectedBehavior: 'Should ask clarifying questions or make broad assumptions',
  },
  {
    id: 'ec2',
    category: 'vague',
    description: 'Vague but domain-specific',
    prompt: 'I need something for my business to manage customers.',
    expectedBehavior: 'Should infer CRM, make assumptions about features',
  },
  {
    id: 'ec3',
    category: 'conflicting',
    description: 'Conflicting requirements',
    prompt: 'Build a completely free app with no user data stored, but also a premium subscription system with user profiles and payment history.',
    expectedBehavior: 'Should detect conflict, document assumptions about resolution',
  },
  {
    id: 'ec4',
    category: 'conflicting',
    description: 'Contradictory access rules',
    prompt: 'All users can see all data. Also, data should be private to each user. Admins cannot access user data.',
    expectedBehavior: 'Should flag contradiction and pick a safe default',
  },
  {
    id: 'ec5',
    category: 'incomplete',
    description: 'Missing critical info',
    prompt: 'Build an app with payments.',
    expectedBehavior: 'Should ask what kind of app, or make broad assumptions',
  },
  {
    id: 'ec6',
    category: 'incomplete',
    description: 'Feature list with no context',
    prompt: 'I need: login, dashboard, reports, export CSV, API access, webhooks, team collaboration.',
    expectedBehavior: 'Should infer it is a SaaS tool, generate reasonable app',
  },
  {
    id: 'ec7',
    category: 'overspecified',
    description: 'Extremely complex requirements',
    prompt: 'Build a multi-tenant SaaS CRM with AI-powered lead scoring, real-time collaboration, offline mode, mobile apps for iOS and Android, 50+ integrations, custom workflow builder, white-labeling, SSO with SAML, granular permissions, and 99.99% uptime SLA.',
    expectedBehavior: 'Should handle gracefully, scope to feasible config',
  },
  {
    id: 'ec8',
    category: 'ambiguous_roles',
    description: 'Unclear role structure',
    prompt: 'Build a platform where everyone can do everything but some people are more important than others.',
    expectedBehavior: 'Should define user/admin roles with appropriate permissions',
  },
  {
    id: 'ec9',
    category: 'non_english',
    description: 'Mixed language',
    prompt: 'Build a CRM app. Los usuarios pueden crear contactos y ver analytics. Only admins can delete.',
    expectedBehavior: 'Should handle mixed language input correctly',
  },
  {
    id: 'ec10',
    category: 'technical_jargon',
    description: 'Heavy technical jargon',
    prompt: 'Implement a CQRS + event-sourced microservices architecture with GraphQL federation, Kafka event bus, Redis cache layer, and ML model serving for a fintech compliance platform.',
    expectedBehavior: 'Should extract intent and map to schema, note architectural preferences',
  },
];
