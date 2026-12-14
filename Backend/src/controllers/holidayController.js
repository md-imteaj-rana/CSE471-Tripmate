// Trip Date & Public Holiday Checker (Member 2 - Module 3, F8)
// Calls the free Nager.Date Public Holiday API on demand for the host's proposed dates.
// Does NOT store external API responses in MongoDB and NEVER blocks trip creation if the API fails.

const HOLIDAY_API_BASE = 'https://date.nager.at/api/v3/PublicHolidays';
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateString(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

// GET /api/trips/holidays/check?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&country=BD
export async function checkTripHolidays(req, res) {
  const startDate = String(req.query.startDate || '').trim();
  const endDate = String(req.query.endDate || '').trim();
  const rawCountry = String(req.query.country || 'BD').trim().toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : 'BD';

  if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
    return res.status(400).json({
      success: false,
      message: 'Please provide valid startDate and endDate in YYYY-MM-DD format.',
    });
  }

  if (endDate < startDate) {
    return res.status(400).json({
      success: false,
      message: 'End date must be on or after start date.',
    });
  }

  const startYear = Number(startDate.slice(0, 4));
  const endYear = Number(endDate.slice(0, 4));

  if (endYear - startYear > 1) {
    return res.status(400).json({
      success: false,
      message: 'Trip date range is too wide to check holidays (maximum 2 calendar years).',
    });
  }

  const yearsToCheck = startYear === endYear ? [startYear] : [startYear, endYear];

  try {
    const allYearHolidays = await Promise.all(
      yearsToCheck.map(async (year) => {
        const response = await fetch(`${HOLIDAY_API_BASE}/${year}/${countryCode}`, {
          signal: AbortSignal.timeout(5000),
        });

        if (!response.ok) {
          throw new Error(`Holiday provider returned status ${response.status}`);
        }

        const data = await response.json();
        return Array.isArray(data) ? data : [];
      })
    );

    // Keep only holidays whose calendar date overlaps [startDate, endDate]
    const overlappingHolidays = allYearHolidays
      .flat()
      .filter((item) => item?.date && item.date >= startDate && item.date <= endDate)
      .map((item) => ({
        date: item.date,
        name: item.name || 'Public Holiday',
        localName: item.localName || '',
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return res.status(200).json({
      success: true,
      data: {
        available: true,
        provider: 'Nager.Date',
        countryCode,
        startDate,
        endDate,
        hasOverlap: overlappingHolidays.length > 0,
        holidays: overlappingHolidays,
      },
    });
  } catch {
    // Graceful fallback: never block trip creation if the external API is down or unreachable
    return res.status(200).json({
      success: true,
      data: {
        available: false,
        provider: 'Nager.Date',
        countryCode,
        startDate,
        endDate,
        hasOverlap: false,
        holidays: [],
        fallbackMessage:
          'Public holiday lookup is temporarily unavailable. You can still create or save your trip normally.',
      },
    });
  }
}
