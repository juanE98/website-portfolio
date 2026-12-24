'use client';

import Image from 'next/image';
import Link from 'next/link';
import { goToSection } from '@/lib/goToSection';
import styles from './Home.module.scss';

export default function Home() {
  return (
    <section id="home" className={styles.pin}>
      <div className={styles.away}>
        <h1 className={`${styles.title} enter`}>
          Hi, I&apos;m Juan<span className={styles.accentDot}>.</span>
        </h1>
        <p className={`${styles.blurb} enter d1`}>
          Backend software engineer based in Brisbane. I work primarily in Java and Spring Boot,
          building APIs and integrations that quietly do their job.
        </p>
        <div className={`${styles.actions} enter d2`}>
          {/* next/link even for hashes: Back does not restore the page after a plain <a href="#..."> */}
          <Link href="#projects" className={`${styles.primary} press`} onNavigate={() => goToSection('projects')}>
            See my work
          </Link>
          <a href="https://github.com/juanE98" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a href="https://www.linkedin.com/in/juan-espares/" target="_blank" rel="noopener noreferrer">
            LinkedIn
          </a>
        </div>
      </div>
      <div className={styles.sink}>
        <Image
          src="/website-portfolio/assets/juan-cutout.webp"
          alt="Juan Espares, smiling, in a navy quarter-zip jumper"
          className={`${styles.portrait} enter d2`}
          width={557}
          height={1012}
          preload
        />
      </div>
    </section>
  );
}
