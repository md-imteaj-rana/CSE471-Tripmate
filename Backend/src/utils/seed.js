import '../config/env.js';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import University from '../models/University.js';
import User from '../models/User.js';
import Trip from '../models/Trip.js';
import { DEFAULT_UNIVERSITIES } from './ensureDefaultUniversities.js';
import { buildBudget } from './budgetCalculator.js';

function daysFromNow(days) {
  const d = new Date();
  d.setHours(9, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

async function seed() {
  try {
    await connectDB();

    // 1. Upsert Universities
    const universityMap = new Map();
    for (const uni of DEFAULT_UNIVERSITIES) {
      const doc = await University.findOneAndUpdate(
        { name: uni.name },
        { $set: uni },
        { upsert: true, returnDocument: 'after' }
      );
      universityMap.set(uni.shortName, doc);
    }

    const bracuId = universityMap.get('BRACU')._id;
    const nsuId = universityMap.get('NSU')._id;
    const buetId = universityMap.get('BUET')._id;

    // 2. Upsert 4 Sample Development Users (1 host, 2 participants, 1 admin)
    const sampleUsers = [
      {
        publicUserId: 'TM-DEV-HOST01',
        username: 'ary_host',
        email: 'ary.host@g.bracu.ac.bd',
        universityId: bracuId,
        role: 'student',
        emailVerifiedAt: new Date(),
        accountStatus: 'active',
        profile: {
          displayName: 'Ary Rahman (Demo Host)',
          avatarUrl: '',
          department: 'CSE',
          bio: 'Development seed host account.',
          travelInterests: ['beach', 'hill'],
        },
        ratingSummary: { average: 4.8, reviewCount: 12 },
        travelGuideBadge: { earned: true, earnedAt: new Date() },
      },
      {
        publicUserId: 'TM-DEV-STU01',
        username: 'sadia_nsu',
        email: 'sadia@northsouth.edu',
        universityId: nsuId,
        role: 'student',
        emailVerifiedAt: new Date(),
        accountStatus: 'active',
        profile: {
          displayName: 'Sadia Islam (Demo Student)',
          avatarUrl: '',
          department: 'BBA',
          bio: 'Development seed participant account.',
          travelInterests: ['beach', 'cultural'],
        },
      },
      {
        publicUserId: 'TM-DEV-STU02',
        username: 'rafi_buet',
        email: 'rafi@buet.ac.bd',
        universityId: buetId,
        role: 'student',
        emailVerifiedAt: new Date(),
        accountStatus: 'active',
        profile: {
          displayName: 'Rafi Ahmed (Demo Student)',
          avatarUrl: '',
          department: 'ME',
          bio: 'Development seed participant account.',
          travelInterests: ['adventure', 'hill'],
        },
      },
      {
        publicUserId: 'TM-DEV-ADMIN01',
        username: 'tripmate_admin',
        email: 'admin@g.bracu.ac.bd',
        universityId: bracuId,
        role: 'admin',
        emailVerifiedAt: new Date(),
        accountStatus: 'active',
        profile: {
          displayName: 'TripMate Admin (Demo)',
          avatarUrl: '',
          department: 'Administration',
          bio: 'Development seed administrator account.',
          travelInterests: [],
        },
      },
    ];

    const userMap = new Map();
    for (const u of sampleUsers) {
      let doc = await User.findOne({
        $or: [
          { email: u.email },
          { username: u.username },
          { publicUserId: u.publicUserId },
        ],
      });
      if (doc) {
        Object.assign(doc, u);
        await doc.save();
      } else {
        doc = await User.create(u);
      }
      userMap.set(u.username, doc);
    }

    const hostUser = userMap.get('ary_host');

    // 3. Upsert Sample Upcoming Published Trips (repeatable by hostId + title)
    const sampleTrips = [
      {
        title: "Cox's Bazar Weekend Escape",
        description:
          'Student-friendly weekend beach getaway to Cox’s Bazar with sunset walks, Inani beach visit, and group seafood dinner.',
        tripType: 'beach',
        destination: { name: "Cox's Bazar", country: 'Bangladesh' },
        startAt: daysFromNow(14),
        endAt: daysFromNow(17),
        registrationDeadline: daysFromNow(10),
        maxParticipants: 10,
        status: 'upcoming',
        registrationOpen: true,
        rules: ['Carry your valid university student ID.', 'Respect group meeting times.'],
        transportPreview: { mode: 'AC Bus', summary: 'Overnight highway coach from Dhaka' },
        accommodationPreview: { type: 'Hotel', summary: 'Shared student rooms near Kolatoli' },
        budgetItems: [
          { category: 'transport', description: 'Round-trip AC Bus', estimatedAmount: 40000 },
          { category: 'accommodation', description: '3-night hotel stay', estimatedAmount: 65000 },
          { category: 'food', description: 'Group meals', estimatedAmount: 45000 },
        ],
      },
      {
        title: "Saint Martin's Island Student Trip",
        description:
          'Explore coral beaches, Chera Dwip boat trip, and stargazing at Saint Martin’s Island with fellow university travelers.',
        tripType: 'beach',
        destination: { name: "Saint Martin's Island", country: 'Bangladesh' },
        startAt: daysFromNow(25),
        endAt: daysFromNow(28),
        registrationDeadline: daysFromNow(20),
        maxParticipants: 20,
        status: 'upcoming',
        registrationOpen: true,
        rules: ['Follow ferry safety instructions.', 'Keep the beach plastic-free.'],
        transportPreview: { mode: 'Bus & Ship', summary: 'Dhaka to Teknaf bus + island ferry' },
        accommodationPreview: { type: 'Resort', summary: 'Beachside eco-cottages' },
        budgetItems: [
          { category: 'transport', description: 'Bus & ship tickets', estimatedAmount: 160000 },
          { category: 'accommodation', description: 'Eco resort stay', estimatedAmount: 140000 },
          { category: 'food', description: 'Island meals', estimatedAmount: 100000 },
        ],
      },
      {
        title: 'Patenga Sunset Day Trip',
        description:
          'Quick coastal breeze trip to Patenga sea beach, naval road photography, and street snacks.',
        tripType: 'leisure',
        destination: { name: 'Patenga', country: 'Bangladesh' },
        startAt: daysFromNow(7),
        endAt: daysFromNow(8),
        registrationDeadline: daysFromNow(5),
        maxParticipants: 5,
        status: 'upcoming',
        registrationOpen: true,
        rules: ['Travel light.', 'Be at the pickup point 15 minutes early.'],
        transportPreview: { mode: 'Train', summary: 'Intercity train to Chattogram' },
        accommodationPreview: { type: 'Guesthouse', summary: '1-night student guesthouse' },
        budgetItems: [
          { category: 'transport', description: 'Train & local ride', estimatedAmount: 15000 },
          { category: 'accommodation', description: 'Shared guesthouse', estimatedAmount: 10000 },
          { category: 'food', description: 'Meals & snacks', estimatedAmount: 10000 },
        ],
      },
    ];

    for (const item of sampleTrips) {
      const { budgetItems, ...tripFields } = item;
      const { budget } = buildBudget({ currency: 'BDT', items: budgetItems }, item.maxParticipants);

      await Trip.findOneAndUpdate(
        { hostId: hostUser._id, title: item.title },
        {
          $set: {
            ...tripFields,
            hostId: hostUser._id,
            budget,
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    console.log('Development seed completed: 4 universities, 4 sample users, 3 upcoming trips.');
  } finally {
    await disconnectDB();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
