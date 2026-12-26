import { expect, it } from 'vitest';
import { fileNameOf } from './sample-photos.js';

it('finds the photo of a dish by its name', () => {
  expect(fileNameOf('Dal Makhani')).toBe('dal-makhani');
  expect(fileNameOf('Gobi 65 (Dry)')).toBe('gobi-65-dry');
});
