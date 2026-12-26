export interface TimelineEvent {
  title: string;
  subtitle: string;
  description: string;
  period: string;
  role: string;
  company: string;
}

// Events are in reverse chronological order (most recent first)
export const timelineEvents: TimelineEvent[] = [
  {
    title: 'Contal Services',
    subtitle: 'Backend Software Engineer | 2024 - Current',
    description: 'Aged-care software for healthcare providers. Cut government API calls by 66–75% and monthly costs by 66% with connection pooling and two-tier caching, and delivered a care management app that automates 2 FTE of manual data entry.',
    period: '2024 — now',
    role: 'Backend Software Engineer',
    company: 'Contal Services',
  },
  {
    title: 'Dye and Durham',
    subtitle: 'Junior Software Engineer | 2023 - 2024',
    description: '.NET microservices and Angular on Kubernetes. Migrated a legacy SOAP integration to REST with zero downtime and brought in Keycloak single sign-on.',
    period: '2023 — 2024',
    role: 'Junior Software Engineer',
    company: 'Dye and Durham',
  },
  {
    title: 'Scriptsoft',
    subtitle: 'Software Developer | 2022 - 2023',
    description: 'Built real-time stock tracking for pharmacy inventory in Power BI, and owned internal systems from development to deployment.',
    period: '2022 — 2023',
    role: 'Software Developer',
    company: 'Scriptsoft',
  },
  {
    title: 'Bachelor of Computer Science',
    subtitle: 'University of Queensland | 2019 - 2022',
    description: 'Pivoted from pharmacy, where I had studied since 2016 and worked since 2017.',
    period: '2019 — 2022',
    role: 'Bachelor of Computer Science',
    company: 'University of Queensland',
  },
];
