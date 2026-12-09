import { initDatabase, closeDb } from '../config/db.js';
import crypto from 'node:crypto';

export function seedDefaultHubs(db) {
  const hubs = [
    {
      id: 'hub-central-security',
      name: 'Central Security & Lost Property Desk',
      hub_type: 'SECURITY_DESK',
      address: 'Main Admin Building, Ground Floor Lobby',
      zone: 'Central Plaza',
      lat: 37.4275,
      lng: -122.1697,
      hours: '24/7'
    },
    {
      id: 'hub-transit-north',
      name: 'North Transit Station Information Kiosk',
      hub_type: 'TRANSIT_OFFICE',
      address: 'North Transit Concourse, Gate B',
      zone: 'North Transit',
      lat: 37.4342,
      lng: -122.1745,
      hours: '06:00 - 22:00'
    },
    {
      id: 'hub-library-desk',
      name: 'Main Library Front Desk',
      hub_type: 'CAMPUS_CENTER',
      address: 'Green Library Atrium',
      zone: 'Academic Core',
      lat: 37.4265,
      lng: -122.1672,
      hours: '08:00 - 23:00'
    },
    {
      id: 'hub-student-union',
      name: 'Student Union Welcome Desk',
      hub_type: 'PUBLIC_SAFE_ZONE',
      address: 'Union Courtyard, Room 102',
      zone: 'South Commons',
      lat: 37.4241,
      lng: -122.1708,
      hours: '08:00 - 21:00'
    }
  ];

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO safe_hubs (id, name, hub_type, address, zone, lat, lng, hours, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  for (const h of hubs) {
    stmt.run(h.id, h.name, h.hub_type, h.address, h.zone, h.lat, h.lng, h.hours);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('migrate.js')) {
  const db = initDatabase();
  seedDefaultHubs(db);
  console.log('Database migrated and default safe hubs ensured.', crypto.randomUUID().slice(0, 8));
  closeDb();
}
