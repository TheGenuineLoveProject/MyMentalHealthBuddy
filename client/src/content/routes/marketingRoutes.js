// =============================================================================
// marketingRoutes — public marketing / informational pages (LOW RISK).
// Extracted verbatim from routes.js to reduce that file's size WITHOUT changing
// runtime behavior. Plain-data route objects (no dynamic params, no monetization,
// no healing/auth coupling). Merged back via `...marketingRoutes`, order preserved.
// =============================================================================
export const marketingRoutes = [
  {
    route: '/about',
    category: 'landing',
    pageLabel: 'About Us',
    title: 'About MyMentalHealthBuddy — Our Mission & Approach',
    description: 'Learn about MyMentalHealthBuddy, a trauma-informed mental wellness platform designed to foster self-love, healing, and emotional growth through evidence-based tools.',
    contentLevels: {
      beginner: {
        title: 'Who We Are',
        subtitle: 'A safe space for your healing journey.',
        bulletPoints: [
          'We believe healing begins with genuine love for yourself',
          'Our tools are designed to be gentle and accessible',
          'You move at your own pace—there is no rush',
          'Your one next step: Explore what feels right for you'
        ]
      },
      intermediate: {
        title: 'Our Approach',
        subtitle: 'Evidence-based tools with compassion at the core.',
        bulletPoints: [
          'All content is trauma-informed and research-backed',
          'We combine wisdom traditions with modern psychology',
          'Privacy and safety are our highest priorities',
          'Your one next step: Try one of our wellness tools'
        ]
      },
      advanced: {
        title: 'Our Foundation',
        subtitle: 'The principles that guide everything we do.',
        bulletPoints: [
          'Grounded in attachment theory, polyvagal theory, and IFS',
          'Educational platform—not therapy or medical care',
          'Built for adults 18+ seeking personal growth',
          'Your one next step: Dive into our healing library'
        ]
      }
    },
    hero: {
      eyebrow: 'About MyMentalHealthBuddy',
      title: 'Healing Starts with',
      titleHighlight: 'Genuine Love.',
      subtitle: 'We created this platform to provide a private, compassionate, and accessible environment for emotional healing. Every tool here is designed with your safety and growth in mind.',
      primaryCta: { label: 'Go to Dashboard', href: '/dashboard' },
      secondaryCta: { label: 'View Our Approach', href: '/about/approach' }
    },
    modules: [
      { icon: 'Heart', title: 'Self-Compassion First', description: 'Everything begins with kindness toward yourself.' },
      { icon: 'Shield', title: 'Trauma-Informed', description: 'All content is designed to feel safe, not overwhelming.' },
      { icon: 'Brain', title: 'Evidence-Based', description: 'Grounded in research and proven psychological frameworks.' }
    ],
    sections: [
      {
        id: 'mission',
        eyebrow: 'Our Mission',
        title: 'Helping you live in genuine love',
        subtitle: 'We believe everyone deserves access to high-quality mental wellness resources.',
        variant: 'glow',
        bullets: [
          'Provide evidence-based tools for emotional healing',
          'Create a safe, private space for personal growth',
          'Make mental wellness accessible to everyone',
          'Support you at every stage of your journey'
        ]
      },
      {
        id: 'values',
        eyebrow: 'Our Values',
        title: 'What guides everything we do',
        subtitle: 'These principles are woven into every tool, every page, every interaction.',
        variant: 'pattern',
        cards: [
          { icon: 'Heart', title: 'Compassion', text: 'We approach every user with warmth and understanding.' },
          { icon: 'Lock', title: 'Privacy', text: 'Your journey is yours alone. We protect it fiercely.' },
          { icon: 'Sparkles', title: 'Accessibility', text: 'Quality wellness tools should be available to everyone.' },
          { icon: 'Brain', title: 'Integrity', text: 'We share research-informed information, cite trusted sources, and say so when evidence is limited.' }
        ]
      }
    ]
  },
  {
    route: '/about/approach',
    category: 'landing',
    pageLabel: 'Our Approach',
    title: 'Our Approach — MyMentalHealthBuddy',
    description: 'Discover the evidence-based, trauma-informed principles that guide MyMentalHealthBuddy. Learn how we combine wisdom traditions with modern psychology.',
    contentLevels: {
      beginner: {
        title: 'How We Help',
        subtitle: 'Simple, gentle tools for real healing.',
        bulletPoints: [
          'We favor approaches with research support and say so when evidence is limited',
          'Everything is designed to feel safe',
          'You are always in control of your experience',
          'Your one next step: Try a breathing exercise'
        ]
      },
      intermediate: {
        title: 'Our Methods',
        subtitle: 'The frameworks behind our tools.',
        bulletPoints: [
          'Somatic practices for body-based healing',
          'Nervous system regulation techniques',
          'Mindfulness and present-moment awareness',
          'Your one next step: Explore our healing library'
        ]
      },
      advanced: {
        title: 'Theoretical Foundations',
        subtitle: 'The research that informs our approach.',
        bulletPoints: [
          'Polyvagal Theory by Dr. Stephen Porges',
          'Internal Family Systems (IFS) by Dr. Richard Schwartz',
          'Somatic Experiencing by Dr. Peter Levine',
          'Your one next step: Read our research summaries'
        ]
      }
    },
    hero: {
      eyebrow: 'Our Approach',
      title: 'Trauma-Informed,',
      titleHighlight: 'Evidence-Based.',
      subtitle: 'Every tool and practice on this platform is grounded in research and designed with your nervous system in mind. We believe healing happens when you feel truly safe.',
      primaryCta: { label: 'Explore Tools', href: '/tools' },
      secondaryCta: { label: 'Back to About', href: '/about' }
    },
    modules: [
      { icon: 'Activity', title: 'Somatic Practices', description: 'Body-based approaches to release stored tension.' },
      { icon: 'Brain', title: 'Nervous System Care', description: 'Tools to expand your window of tolerance.' },
      { icon: 'Eye', title: 'Inner Work', description: 'Gentle exploration of your inner landscape.' }
    ],
    sections: [
      {
        id: 'principles',
        eyebrow: 'Core Principles',
        title: 'What makes our approach different',
        subtitle: 'These principles guide every tool, every word, every interaction.',
        variant: 'glow',
        cards: [
          { icon: 'Shield', title: 'Safety First', text: 'Nothing here will push you faster than you are ready for.' },
          { icon: 'Heart', title: 'Self-Compassion', text: 'We meet you with kindness, exactly as you are.' },
          { icon: 'Compass', title: 'Your Pace', text: 'You are the expert on your own experience.' },
          { icon: 'Sparkles', title: 'Gentle Progress', text: 'Small steps are celebrated. Hard days are honored.' }
        ]
      }
    ]
  },
  {
    route: '/features',
    category: 'landing',
    pageLabel: 'Platform Features',
    title: 'Features — MyMentalHealthBuddy',
    description: 'Discover wellness tools, a supportive AI wellness companion (not therapy), journaling, mood tracking, and healing resources on MyMentalHealthBuddy platform.',
    contentLevels: {
      beginner: {
        title: 'What You Can Do Here',
        subtitle: 'Simple tools designed for your wellness journey.',
        bulletPoints: [
          'Journal your thoughts in a safe, private space',
          'Track your mood to understand patterns',
          'Access guided breathing and grounding exercises',
          'Your one next step: Try one tool that feels right'
        ]
      },
      intermediate: {
        title: 'Your Wellness Toolkit',
        subtitle: 'Research-informed tools for deeper exploration.',
        bulletPoints: [
          'Supportive AI chat for reflection (not therapy)',
          'Personalized healing recommendations',
          'Progress tracking and streak rewards',
          'Your one next step: Explore the dashboard'
        ]
      },
      advanced: {
        title: 'Premium Features',
        subtitle: 'Advanced tools for your transformation.',
        bulletPoints: [
          'A growing library of wellness tools and guides',
          'Deep-dive healing protocols and frameworks',
          'Priority AI support with enhanced context',
          'Your one next step: Upgrade your experience'
        ]
      }
    },
    hero: {
      eyebrow: 'Platform Features',
      title: 'Everything you need',
      titleHighlight: 'to heal and grow.',
      subtitle: 'From simple breathing exercises to a supportive AI wellness companion, our platform offers a toolkit designed to support your unique journey toward genuine self-love. It is educational support, not therapy.',
      primaryCta: { label: 'Get Started Free', href: '/register' },
      secondaryCta: { label: 'View Pricing', href: '/pricing' }
    },
    modules: [
      { icon: 'MessageCircle', title: 'AI Wellness Companion', description: 'Supportive AI chat for reflection, available 24/7. Not therapy and not for emergencies.' },
      { icon: 'BookOpen', title: 'Journaling', description: 'Private space to process thoughts and emotions.' },
      { icon: 'Activity', title: 'Mood Tracking', description: 'Understand your emotional patterns over time.' },
      { icon: 'Brain', title: 'Wellness Tools', description: 'Breathing, grounding, and somatic exercises.' },
      { icon: 'Award', title: 'Progress Tracking', description: 'Celebrate your growth with streaks and achievements.' },
      { icon: 'Shield', title: 'Crisis Support', description: 'Immediate access to crisis resources when needed.' }
    ],
    sections: [
      {
        id: 'core-tools',
        eyebrow: 'Core Tools',
        title: 'Free tools to start your journey',
        subtitle: 'These foundational tools are available to everyone, no subscription required.',
        variant: 'glow',
        cards: [
          { icon: 'BookOpen', title: 'Daily Journal', text: 'Write freely in your private digital journal.' },
          { icon: 'Activity', title: 'Mood Check-In', text: 'Quick emotional check-ins to track your state.' },
          { icon: 'Wind', title: 'Breathing Exercises', text: 'Guided breathing for calm and regulation.' },
          { icon: 'Heart', title: 'Affirmations', text: 'Daily words of encouragement and self-love.' }
        ]
      },
      {
        id: 'premium-tools',
        eyebrow: 'Premium Features',
        title: 'Advanced tools for deeper healing',
        subtitle: 'Unlock the full power of the platform with a subscription.',
        variant: 'pattern',
        cards: [
          { icon: 'MessageCircle', title: 'Unlimited AI Chat', text: 'No daily limit on reflection chats with your AI wellness companion.' },
          { icon: 'Target', title: 'Personalized Paths', text: 'Custom healing journeys based on your needs.' },
          { icon: 'Zap', title: 'Elite Tools', text: 'Advanced cognitive and emotional exercises.' },
          { icon: 'Star', title: 'Priority Support', text: 'Enhanced AI responses and faster processing.' }
        ]
      }
    ]
  },
  {
    route: '/testimonials',
    category: 'landing',
    pageLabel: 'Testimonials',
    title: 'Testimonials — MyMentalHealthBuddy',
    description: 'Example experiences (illustrative) showing how people might use MyMentalHealthBuddy tools. These are not reviews from real members.',
    contentLevels: {
      beginner: {
        title: 'Stories of Hope',
        subtitle: 'Illustrative examples of how someone might begin.',
        bulletPoints: [
          'Every journey begins with a single step',
          'You are not alone in what you are feeling',
          'Small changes can lead to meaningful transformation',
          'Your one next step: Read one story that resonates with you'
        ]
      },
      intermediate: {
        title: 'Journeys of Growth',
        subtitle: 'Discover how others have used these tools.',
        bulletPoints: [
          'Learn which features helped others most',
          'Small, consistent practice is often easier to keep up',
          'Find inspiration in shared experiences',
          'Your one next step: Consider starting your own journey'
        ]
      },
      advanced: {
        title: 'Transformation Stories',
        subtitle: 'In-depth accounts of personal growth and healing.',
        bulletPoints: [
          'Deep dives into individual healing journeys',
          'Examples of how tools can fit into daily life',
          'Ideas for building gentle, sustainable habits',
          'Your one next step: Join our community of growth'
        ]
      }
    },
    hero: {
      eyebrow: 'Example Experiences (illustrative)',
      title: 'How people might',
      titleHighlight: 'use these tools.',
      subtitle: 'These are illustrative examples written by our team, not reviews from real members. We will share real stories here only with permission. Everyone’s experience is different.',
      primaryCta: { label: 'Try It Free', href: '/register' },
      secondaryCta: { label: 'Explore Features', href: '/features' }
    },
    modules: [
      { icon: 'Heart', title: 'Self-Love', description: 'Stories of learning to embrace and accept oneself.' },
      { icon: 'Sparkles', title: 'Growth', description: 'Journeys of personal development and transformation.' },
      { icon: 'Shield', title: 'Healing', description: 'Accounts of recovery and emotional wellness.' }
    ],
    sections: [
      {
        id: 'featured-stories',
        eyebrow: 'Featured Stories',
        title: 'Illustrative examples',
        subtitle: 'Composite examples to show how the tools can be used. They are not real member reviews, and results vary.',
        variant: 'glow',
        cards: [
          { icon: 'Quote', title: 'Finding Peace', text: 'Example: someone who feels tense after work tries a two-minute breathing exercise and notices a little more calm.' },
          { icon: 'Quote', title: 'Learning Self-Compassion', text: 'Example: someone uses the AI companion to practice speaking to themselves the way a kind friend would.' },
          { icon: 'Quote', title: 'Daily Practice', text: 'Example: someone writes three lines in their private journal each morning to sort through their thoughts.' },
          { icon: 'Quote', title: 'Reconnecting', text: 'Example: someone uses gentle reflection prompts to notice old patterns, and brings what comes up to a therapist.' }
        ]
      },
      {
        id: 'impact',
        eyebrow: 'What the tools offer',
        title: 'Gentle support, at your pace',
        subtitle: 'What you can find here, free to start.',
        variant: 'pattern',
        bullets: [
          'A private journal for your thoughts',
          'Breathing and grounding exercises you can use any time',
          'Daily check-ins to notice your emotional patterns',
          'In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line).'
        ]
      }
    ]
  },
];
