import '../config/env.js';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import University from '../models/University.js';
import User from '../models/User.js';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import AttendeePayment from '../models/AttendeePayment.js';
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
        privateDetails: {
          transport: {
            mode: 'AC Bus',
            departureCity: 'Dhaka',
            departureAt: daysFromNow(14),
            meetingPoint: 'Kolapara bus counter, Sayedabad (7:30 PM)',
            returnAt: daysFromNow(17),
            note: 'Bring a printed or digital ticket confirmation.',
          },
          accommodation: {
            name: 'Hotel Sea Pearl (DEV DEMO)',
            location: 'Kolatoli Road, Cox’s Bazar',
            checkInAt: daysFromNow(15),
            checkOutAt: daysFromNow(17),
            roomType: 'Shared twin room',
            note: 'Check-in after 12:00 PM.',
          },
          paymentInstructions:
            'Send your share to the host by bKash/cash before the registration deadline and tell the host. TripMate does not process payments.',
        },
        itinerary: [
          {
            date: daysFromNow(15),
            dayLabel: 'Day 1',
            activities: [
              { title: 'Arrive and hotel check-in', startTime: '09:00' },
              { title: 'Laboni beach sunset walk', startTime: '16:30', location: 'Laboni Beach' },
            ],
          },
          {
            date: daysFromNow(16),
            dayLabel: 'Day 2',
            activities: [
              { title: 'Inani beach visit', startTime: '10:00', location: 'Inani' },
              { title: 'Group seafood dinner', startTime: '20:00' },
            ],
          },
        ],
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
      {
        title: 'Sajek Valley Student Trip (DEV completed demo)',
        description: 'Past demo trip used to show the Completed tab in My Trips.',
        tripType: 'hill',
        destination: { name: 'Sajek Valley', country: 'Bangladesh' },
        startAt: daysFromNow(-20),
        endAt: daysFromNow(-18),
        registrationDeadline: daysFromNow(-25),
        maxParticipants: 12,
        status: 'completed',
        registrationOpen: false,
        rules: ['Dress warmly.'],
        transportPreview: { mode: 'Bus', summary: 'Hill bus' },
        accommodationPreview: { type: 'Cottage', summary: 'Hilltop cottage' },
        budgetItems: [{ category: 'transport', description: 'Bus', estimatedAmount: 60000 }],
      },
      {
        title: 'Rangamati Lake Trip (DEV cancelled demo)',
        description: 'Cancelled demo trip used to show the Cancelled tab in My Trips.',
        tripType: 'leisure',
        destination: { name: 'Rangamati', country: 'Bangladesh' },
        startAt: daysFromNow(40),
        endAt: daysFromNow(42),
        registrationDeadline: daysFromNow(35),
        maxParticipants: 8,
        status: 'cancelled',
        cancellationReason: 'Heavy rain forecast; the host cancelled the trip.',
        registrationOpen: false,
        rules: [],
        transportPreview: { mode: 'Bus', summary: 'Coach' },
        accommodationPreview: { type: 'Resort', summary: 'Lakeside' },
        budgetItems: [{ category: 'transport', description: 'Bus', estimatedAmount: 40000 }],
      },
    ];

    const savedTrips = new Map();
    for (const item of sampleTrips) {
      const { budgetItems, ...tripFields } = item;
      const { budget } = buildBudget({ currency: 'BDT', items: budgetItems }, item.maxParticipants);

      const saved = await Trip.findOneAndUpdate(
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
      savedTrips.set(item.title, saved);
    }

    // Optional: node src/utils/seed.js you@university.edu  (or npm run seed -- you@university.edu)
    // attaches demo My Trips data (accepted, pending, completed, cancelled) to YOUR real account.
    const demoEmail = process.argv[2]?.toLowerCase().trim();
    if (demoEmail) {
      const me = await User.findOne({ email: demoEmail });
      if (!me) {
        console.warn(`No user with email ${demoEmail}. Sign up in the app first, then re-run the seed.`);
      } else {
        const demo = [
          { title: "Cox's Bazar Weekend Escape", status: 'accepted', paid: 5000 },
          { title: "Saint Martin's Island Student Trip", status: 'pending' },
          { title: 'Sajek Valley Student Trip (DEV completed demo)', status: 'accepted', paid: 5000 },
          { title: 'Rangamati Lake Trip (DEV cancelled demo)', status: 'accepted', paid: 0 },
        ];
        for (const d of demo) {
          const trip = savedTrips.get(d.title);
          await TripParticipant.findOneAndUpdate(
            { tripId: trip._id, userId: me._id },
            {
              $set: {
                status: d.status,
                requestedAt: new Date(),
                decidedAt: d.status === 'accepted' ? new Date() : null,
                decidedBy: d.status === 'accepted' ? hostUser._id : null,
              },
            },
            { upsert: true }
          );
          if (d.status === 'accepted') {
            const due = trip.budget?.estimatedPerPerson || 0;
            await AttendeePayment.findOneAndUpdate(
              { tripId: trip._id, userId: me._id },
              {
                $set: {
                  amountDue: due,
                  amountPaid: d.paid,
                  status: d.paid <= 0 ? 'unpaid' : d.paid >= due ? 'paid' : 'partially_paid',
                  updatedBy: hostUser._id,
                  lastUpdatedAt: new Date(),
                },
              },
              { upsert: true }
            );
          }
        }
        console.log(`Attached My Trips demo data to ${demoEmail}.`);
      }
    }

    console.log('Development seed completed: 4 universities, 4 sample users, 5 sample trips.');
  } finally {
    await disconnectDB();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
