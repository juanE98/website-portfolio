import { timelineEvents } from '@/data/timelineEvents';

describe('timelineEvents data', () => {
  describe('date integrity', () => {
    it('should have Contal Services with correct dates (2024 - Current)', () => {
      const contal = timelineEvents.find(e => e.title === 'Contal Services');
      expect(contal).toBeDefined();
      expect(contal?.subtitle).toContain('2024 - Current');
    });

    it('should have Dye and Durham with correct dates (2023 - 2024)', () => {
      const dyeDurham = timelineEvents.find(e => e.title === 'Dye and Durham');
      expect(dyeDurham).toBeDefined();
      expect(dyeDurham?.subtitle).toContain('2023 - 2024');
    });

    it('should have Scriptsoft with correct dates (2022 - 2023)', () => {
      const scriptsoft = timelineEvents.find(e => e.title === 'Scriptsoft');
      expect(scriptsoft).toBeDefined();
      expect(scriptsoft?.subtitle).toContain('2022 - 2023');
    });

    it('should have Bachelor of Computer Science with correct dates (2019 - 2022)', () => {
      const bcs = timelineEvents.find(e => e.title === 'Bachelor of Computer Science');
      expect(bcs).toBeDefined();
      expect(bcs?.subtitle).toContain('2019 - 2022');
    });
  });

  describe('chronological order', () => {
    it('should be in reverse chronological order (most recent first)', () => {
      const titles = timelineEvents.map(e => e.title);
      expect(titles[0]).toBe('Contal Services');
      expect(titles[1]).toBe('Dye and Durham');
      expect(titles[2]).toBe('Scriptsoft');
      expect(titles[3]).toBe('Bachelor of Computer Science');
    });
  });

  describe('data structure', () => {
    it('should have exactly 4 timeline events', () => {
      expect(timelineEvents).toHaveLength(4);
    });

    it('should have required fields for all events', () => {
      timelineEvents.forEach(event => {
        expect(event.title).toBeDefined();
        expect(event.title.length).toBeGreaterThan(0);
        expect(event.subtitle).toBeDefined();
        expect(event.subtitle.length).toBeGreaterThan(0);
        expect(event.description).toBeDefined();
      });
    });
  });
});
