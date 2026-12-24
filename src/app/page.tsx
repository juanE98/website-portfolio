import Header from '@/components/Header/Header';
import Home from '@/components/Home/Home';
import ImageCarousel from '@/components/ImageCarousel/ImageCarousel';
import About from '@/components/About/About';
import Timeline from '@/components/Timeline/Timeline';
import Projects from '@/components/Projects/Projects';
import Footer from '@/components/Footer/Footer';
import styles from './page.module.scss';

export default function Page() {
  return (
    <main>
      <Header />
      <div className={styles.shell}>
        <Home />
        <div className={styles.rest}>
          <ImageCarousel />
          <About />
          <Timeline />
          <Projects />
          <Footer />
        </div>
      </div>
    </main>
  );
}
