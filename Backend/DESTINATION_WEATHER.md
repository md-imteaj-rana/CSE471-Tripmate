# Step 12 · Member 1 · Destination weather

Open **Trip Details** and scroll below the map. The forecast uses the trip’s
saved coordinates and calendar dates. For older trips with no pin, a unique
exact match from the map search gives an approximate location. If the match
is ambiguous, the host can add a pin in **Manage Trip**.

## API

`GET /api/trips/:tripId/weather` uses the existing student or admin session.
No body or query parameters are needed. Only the host and admins can view a
draft. The route reads the trip without modifying it.

Example response for a one-day trip

```json
{
  "success": true,
  "data": {
    "status": "available",
    "approximate": false,
    "partial": false,
    "ongoing": false,
    "days": [
      { "date": "2026-12-20", "code": 3, "high": 23.1, "low": 14.1, "precipitation": 0 }
    ]
  }
}
```

Dates are local to the destination. Each day includes a WMO condition code,
high and low temperatures in °C and maximum precipitation probability in
percent. Missing readings are null. The response excludes elapsed days.

- `partial` means some remaining trip dates are unavailable.
- `too_early` includes the earliest expected forecast date in `availableFrom`.
- `past` means the trip has ended. `no_location` means a host pin is needed.
- Invalid IDs or dates return 400. Missing sessions return 401, suspended
  accounts return 403 and hidden or missing trips return 404. A service
  failure returns 503 and the weather card offers a retry.

The [Open-Meteo forecast API](https://open-meteo.com/en/docs) covers up to
16 days including today. This course project uses its [non-commercial
service](https://open-meteo.com/en/terms). No API key or database migration
is needed. Forecasts stay in server memory for up to ten minutes, expiring
at destination midnight if earlier. Nothing is saved to MongoDB.

## Demo and tests

1. Pin a destination and create a trip starting tomorrow. Verify the dates
   and weather in Trip Details.
2. Extend the trip beyond the next 16 days to see partial coverage. Move
   the whole trip a month ahead to check the suggested return date.
3. Run `node --test` from Backend with `TRIPMATE_TEST_MONGO_URI` set to a local
   MongoDB server such as `mongodb://127.0.0.1:27017` for the integration tests.
   From Frontend/TripMate, run `npm run lint` and `npm run build`.
