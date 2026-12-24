import styles from './Footer.module.scss';

export default function Footer() {
  return (
    <footer id="contact" className={styles.footer}>
      <span className={styles.heading}>Let&apos;s connect.</span>
      <div className={styles.links}>
        <a href="https://www.linkedin.com/in/juan-espares/" target="_blank" rel="noopener noreferrer">
          LinkedIn
        </a>
        <a href="https://github.com/juanE98" target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </div>
    </footer>
  );
}
