export interface Technology {
  name: string;
  tag: string;
  icon: string;
  color: string; // the brand's, for the icon tile
  blurb: string;
}

const ASSETS = '/website-portfolio/assets/icons';
// From simpleicons.org (CC0), saved in the brand's colour; .NET's is lightened to show on the dark page.
const brand = (slug: string, color: string) => ({
  icon: `${ASSETS}/${slug}.svg`,
  color: `#${color}`,
});

/** One list per row of the carousel. */
export const TECHNOLOGY_ROWS: { label: string; technologies: Technology[] }[] = [
  {
    label: 'Languages and frameworks',
    technologies: [
      { name: 'Java', tag: 'Backend', icon: `${ASSETS}/java-cup.svg`, color: '#ed8b00', blurb: 'My daily driver. Spring Boot APIs, the works.' },
      { name: 'Spring Boot', tag: 'Backend', ...brand('springboot', '6db33f'), blurb: 'REST + Security + Data JPA. Production-grade backends.' },
      { name: '.NET / C#', tag: 'Backend', ...brand('dotnet', '8a6cf0'), blurb: 'Two roles in .NET — micro and monolith flavours.' },
      { name: 'Node.js', tag: 'Backend', ...brand('nodedotjs', '5fa04e'), blurb: 'Express reverse proxy fronting a Synology NAS. Adds the RBAC layer DSM doesn’t ship with.' },
      { name: 'Python', tag: 'Data', ...brand('python', '3776ab'), blurb: 'FPL data crunching and health-analytics scripts.' },
      { name: 'TypeScript', tag: 'Frontend', ...brand('typescript', '3178c6'), blurb: 'When backend folks need a frontend that doesn’t fall over.' },
      { name: 'React', tag: 'Frontend', ...brand('react', '61dafb'), blurb: 'End-to-end work on a care management system frontend.' },
      { name: 'Angular', tag: 'Frontend', ...brand('angular', 'dd0031'), blurb: 'Customer portal work at Dye & Durham.' },
    ],
  },
  {
    label: 'Data, cloud and tools',
    technologies: [
      { name: 'PostgreSQL', tag: 'Data', ...brand('postgresql', '4169e1'), blurb: 'Schema design, query tuning, indexes that actually help.' },
      { name: 'AWS', tag: 'Cloud', icon: `${ASSETS}/21.png`, color: '#ff9900', blurb: 'Solutions Architect Associate. Lambda, API Gateway, RDS.' },
      { name: 'Docker', tag: 'DevOps', ...brand('docker', '2496ed'), blurb: 'Local dev parity, CI image builds, multi-stage Dockerfiles.' },
      { name: 'Kubernetes', tag: 'DevOps', ...brand('kubernetes', '326ce5'), blurb: 'Deployed .NET microservices on GKE in production.' },
      { name: 'GitHub Actions', tag: 'DevOps', ...brand('githubactions', '2088ff'), blurb: 'CI/CD for build, test, and deploy of this portfolio.' },
      { name: 'Linux', tag: 'DevOps', ...brand('linux', 'e6edf3'), blurb: 'Comfortable in a shell. Bash scripts where it counts.' },
      { name: 'Git', tag: 'DevOps', ...brand('git', 'f05032'), blurb: 'Rebase, bisect, the lot. Trunk-based by default.' },
      { name: 'Claude Code', tag: 'AI', ...brand('claude', 'd97757'), blurb: 'My daily AI pair-programming workflow.' },
    ],
  },
];
