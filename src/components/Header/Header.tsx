'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { settleOnTurn } from '@/lib/glide';
import { goToSection } from '@/lib/goToSection';
import styles from './Header.module.scss';

const SECTIONS = [
  { id: 'about', label: 'About' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'contact', label: 'Contact' },
];

export default function Header() {
  // Feature pages show only a link back home.
  const isHomePage = usePathname() === '/';
  // Here because the header is on every page.
  useEffect(settleOnTurn, []);

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        {/* next/link even for hashes: Back does not restore the page after a plain <a href="#..."> */}
        <Link href={isHomePage ? '#top' : '/'} className={styles.brand} onNavigate={() => goToSection('top')}>
          <Image
            src="/website-portfolio/assets/je-logo.png"
            alt=""
            width={44}
            height={44}
            loading="eager"
            className={styles.logo}
          />
          juan<span className={styles.brandDot}>.</span>espares
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          {isHomePage ? (
            SECTIONS.map(({ id, label }) => (
              <Link key={id} href={`#${id}`} className={styles.link} onNavigate={() => goToSection(id)}>
                {label}
              </Link>
            ))
          ) : (
            <Link href="/" className={styles.link}>
              Home
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
