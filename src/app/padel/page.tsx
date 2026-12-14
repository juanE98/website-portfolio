import type { Metadata } from 'next';
import Header from '@/components/Header/Header';
import PadelWeather from '@/components/PadelWeather/PadelWeather';
import Footer from '@/components/Footer/Footer';

export const metadata: Metadata = {
  title: 'Court Weather - Juan Espares',
  description: 'When to play padel at The Gap, Brisbane, for the next two weeks.',
};

export default function PadelPage() {
  return (
    <main>
      <Header />
      <PadelWeather />
      <Footer />
    </main>
  );
}
