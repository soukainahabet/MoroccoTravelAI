/** Test data builders for accommodation specs (not used by the application). */
import { Accommodation } from '../../../core/api/listing';
import { PageResponse } from '../../../core/api/page';

export const accommodation = (id: number, overrides: Partial<Accommodation> = {}): Accommodation => ({
  id,
  destination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' },
  name: `Riad ${id}`,
  description: `Description ${id}`,
  address: null,
  latitude: null,
  longitude: null,
  imageUrl: null,
  status: 'ACTIVE',
  accommodationType: 'RIAD',
  starRating: null,
  pricePerNight: null,
  checkInTime: null,
  checkOutTime: null,
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

export const page = <T>(content: T[], number = 0, totalElements = content.length, size = 12): PageResponse<T> => {
  const totalPages = Math.ceil(totalElements / size);
  return { content, number, size, totalElements, totalPages, first: number === 0, last: number >= totalPages - 1 };
};
