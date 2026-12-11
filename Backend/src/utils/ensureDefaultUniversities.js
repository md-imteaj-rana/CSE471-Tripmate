import University from '../models/University.js';

export const DEFAULT_UNIVERSITIES = [
  {
    name: 'BRAC University',
    shortName: 'BRACU',
    emailDomains: ['g.bracu.ac.bd', 'bracu.ac.bd'],
    isActive: true,
  },
  {
    name: 'North South University',
    shortName: 'NSU',
    emailDomains: ['northsouth.edu'],
    isActive: true,
  },
  {
    name: 'Bangladesh University of Engineering and Technology',
    shortName: 'BUET',
    emailDomains: ['buet.ac.bd', 'ug.buet.ac.bd'],
    isActive: true,
  },
  {
    name: 'University of Dhaka',
    shortName: 'DU',
    emailDomains: ['du.ac.bd', 'students.du.ac.bd'],
    isActive: true,
  },
];

export async function ensureDefaultUniversities() {
  const count = await University.estimatedDocumentCount();
  if (count > 0) return;

  for (const uni of DEFAULT_UNIVERSITIES) {
    await University.updateOne(
      { name: uni.name },
      { $setOnInsert: uni },
      { upsert: true }
    );
  }
  console.log('Seeded default approved universities.');
}
