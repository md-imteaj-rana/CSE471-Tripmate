# Step 11 · Member 1 · Destination map

In **Host a Trip** or **Manage Trip**, enter a public destination such as Sylhet.
Choose **Find on map** and select a result, or use **Place pin manually**.
Click the map to adjust the pin. Keyboard users can focus the map, move with
the arrow keys, then choose **Use map center**. Save and open **View Trip**.
Check that the same location appears after a reload.

## Data and routes

The existing Trip document holds the public destination. No migration or API
key is required. Trips without coordinates remain valid. Trip Details can
look up an approximate location by name without saving it. Private meeting
points remain separate.

All routes below require the existing student or admin session.

- `GET /api/trips/destinations?q=Sylhet&country=Bangladesh` returns up to five
  candidates in `data`. An empty list means no matches. Country defaults to
  Bangladesh. Invalid input returns 400 and search outages return 503.
- `POST /api/trips` accepts the destination below alongside the usual trip
  fields. `PUT /api/trips/:tripId` accepts it from the host only. Use two null
  coordinates to remove a pin. A name or country change without new coordinates
  clears the previous pin. Partial or out-of-range coordinates return 400.
- `GET /api/trips/:tripId` returns the saved location in `data.destination`.
  The existing draft visibility rules apply. An absent session returns 401
  and an unauthorized edit returns 403.

```json
{
  "destination": {
    "name": "Sylhet",
    "country": "Bangladesh",
    "address": "Sylhet, Sylhet Sadar Upazila, Sylhet Division, Bangladesh",
    "latitude": 24.89922,
    "longitude": 91.8685271
  }
}
```

Search results are cached in memory for 15 minutes. Only the selected fields
are stored in MongoDB. [Photon](https://github.com/komoot/photon#demo-server)
provides occasional searches for the course demo. For heavier usage, set
`PHOTON_SEARCH_URL` to your own Photon search endpoint. The map uses
[OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/).

## Verification

From Backend, run `node --test` with `TRIPMATE_TEST_MONGO_URI` set to a local
MongoDB server URL such as `mongodb://127.0.0.1:27017`. The integration tests
use isolated databases and mock Firebase token verification and Photon.
From Frontend/TripMate, install dependencies with `npm ci`, then run
`npm run lint` and `npm run build`.
