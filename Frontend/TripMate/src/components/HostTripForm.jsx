import { useRef, useState } from 'react';
import { createTrip } from '../api/tripApi';
import { toApiBudget, validateItems } from '../utils/budget';
import BudgetEditor from './BudgetEditor';
<<<<<<< HEAD
import { DestinationPicker } from './DestinationLocation';
=======
import HolidayCheckBox from './HolidayCheckBox';
>>>>>>> 3d65776514f3d1103cd33060a4f19117401d5bab
import Loading from './Loading';

const DESTINATIONS = [
  "Cox's Bazar",
  "Saint Martin's Island",
  'Sajek Valley',
  'Bandarban',
  'Rangamati',
  'Sylhet',
  'Patenga',
  'Sundarbans',
];

const INITIAL_FORM = {
  title: '',
  description: '',
  destinationName: '',
  pin: null,
  startAt: '',
  endAt: '',
  registrationDeadline: '',
  maxParticipants: '',
  tripType: 'leisure',
  transportMode: '',
  transportSummary: '',
  accommodationType: '',
  accommodationSummary: '',
  rulesText: '',
  coverImageUrl: '',
};

export default function HostTripForm({ onTripCreated }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [customPlace, setCustomPlace] = useState(false);
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [budgetCurrency, setBudgetCurrency] = useState('BDT');
  const [budgetItems, setBudgetItems] = useState([]);
  const fileInputRef = useRef(null);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value, ...(name === 'destinationName' && { pin: null }) }));
    setError('');
  }

  // Reads the chosen image in the browser so we can preview and save it easily
  function handleImageChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setError('Please choose an image smaller than 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      updateField('coverImageUrl', String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  }

  async function submitTrip(status) {
    setError('');
    setSuccess('');

    // Basic frontend validation before calling the backend
    if (
      !form.title.trim() ||
      !form.description.trim() ||
      !form.destinationName.trim() ||
      !form.startAt ||
      !form.endAt ||
      !form.registrationDeadline ||
      !form.maxParticipants
    ) {
      setError('Please fill in all required fields (*).');
      return;
    }

    if (form.endAt < form.startAt) {
      setError('End Date must be on or after Start Date.');
      return;
    }

    if (form.registrationDeadline > form.startAt) {
      setError('Registration Deadline must be on or before Start Date.');
      return;
    }

    const budgetProblem = validateItems(budgetItems);
    if (budgetProblem) {
      setError(budgetProblem);
      return;
    }

    setSaving(status);
    try {
      const rulesArray = form.rulesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const response = await createTrip({
        title: form.title.trim(),
        description: form.description.trim(),
        coverImageUrl: form.coverImageUrl,
        tripType: form.tripType,
        destination: {
          name: form.destinationName.trim(),
          country: 'Bangladesh',
          ...form.pin,
        },
        startAt: form.startAt,
        endAt: form.endAt,
        registrationDeadline: form.registrationDeadline,
        maxParticipants: Number(form.maxParticipants),
        status,
        rules: rulesArray,
        transportPreview: {
          mode: form.transportMode.trim(),
          summary: form.transportSummary.trim(),
        },
        accommodationPreview: {
          type: form.accommodationType.trim(),
          summary: form.accommodationSummary.trim(),
        },
        budget: toApiBudget(budgetCurrency, budgetItems),
      });

      setSuccess(response.message);
      setForm(INITIAL_FORM);
      setBudgetItems([]);
      setBudgetCurrency('BDT');
      setCustomPlace(false);
      onTripCreated(response.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitTrip('upcoming');
  }

  return (
    <form className="trip-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="alert alert--success" role="status" aria-live="polite">
          {success}
        </div>
      )}

      {/* Top Row: Destination Image Upload + Tour Description (Matches Figma) */}
      <div className="two-col-grid">
        <div className="dashed-box">
          <label htmlFor="trip-image">Upload a picture of the destination</label>
          <input
            ref={fileInputRef}
            id="trip-image"
            type="file"
            accept="image/*"
            className="visually-hidden"
            onChange={handleImageChange}
          />

          {form.coverImageUrl ? (
            <>
              <img
                src={form.coverImageUrl}
                alt="Destination preview"
                className="upload-preview"
              />
              <button
                type="button"
                className="nav-btn"
                onClick={() => updateField('coverImageUrl', '')}
              >
                Remove Photo
              </button>
            </>
          ) : (
            <button
              type="button"
              className="upload-plus-btn"
              aria-label="Upload destination picture"
              onClick={() => fileInputRef.current?.click()}
            >
              +
            </button>
          )}
        </div>

        <div className="dashed-box">
          <label htmlFor="trip-description">Tour Description *</label>
          <textarea
            id="trip-description"
            name="description"
            className="description-textarea"
            placeholder="Describe your tour plans...."
            required
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
          />
        </div>
      </div>

      {/* Middle Two-Column Core Fields (Matches Figma) */}
      <div className="two-col-grid">
        <div className="form-col">
          <div className="pill-row">
            <label htmlFor="trip-title">Trip Title : *</label>
            <div className="pill-input-wrap">
              <input
                id="trip-title"
                name="title"
                type="text"
                className="pill-input"
                placeholder="e.g. Cox's Bazar Escape"
                required
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
              />
            </div>
          </div>

          <div className="pill-row">
            <label htmlFor="trip-destination">Where to : *</label>
            <div className="pill-input-wrap">
              {customPlace ? (
                <input
                  id="trip-destination"
                  name="destinationName"
                  type="text"
                  className="pill-input"
                  placeholder="Type destination name"
                  required
                  value={form.destinationName}
                  onChange={(e) => updateField('destinationName', e.target.value)}
                />
              ) : (
                <select
                  id="trip-destination"
                  name="destinationName"
                  className="pill-input"
                  required
                  value={form.destinationName}
                  onChange={(e) => updateField('destinationName', e.target.value)}
                >
                  <option value="">Select Place</option>
                  {DESTINATIONS.map((place) => (
                    <option key={place} value={place}>
                      {place}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                className="small-plus-btn"
                title={customPlace ? 'Choose from list' : 'Type custom place'}
                aria-label={customPlace ? 'Choose from list' : 'Type custom place'}
                onClick={() => {
                  setCustomPlace((prev) => !prev);
                  updateField('destinationName', '');
                }}
              >
                {customPlace ? '×' : '+'}
              </button>
            </div>
          </div>

          <div className="pill-row">
            <label htmlFor="trip-start">Start Date : *</label>
            <div className="pill-input-wrap">
              <input
                id="trip-start"
                name="startAt"
                type="date"
                className="pill-input"
                required
                value={form.startAt}
                onChange={(e) => updateField('startAt', e.target.value)}
              />
            </div>
          </div>

          <div className="pill-row">
            <label htmlFor="trip-end">End Date : *</label>
            <div className="pill-input-wrap">
              <input
                id="trip-end"
                name="endAt"
                type="date"
                className="pill-input"
                required
                min={form.startAt || undefined}
                value={form.endAt}
                onChange={(e) => updateField('endAt', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="form-col">
          <div className="pill-row">
            <label htmlFor="trip-deadline">Registration Deadline : *</label>
            <div className="pill-input-wrap">
              <input
                id="trip-deadline"
                name="registrationDeadline"
                type="date"
                className="pill-input"
                required
                max={form.startAt || undefined}
                value={form.registrationDeadline}
                onChange={(e) => updateField('registrationDeadline', e.target.value)}
              />
            </div>
          </div>

          <div className="pill-row">
            <label htmlFor="trip-capacity">Max capacity: *</label>
            <div className="pill-input-wrap">
              <input
                id="trip-capacity"
                name="maxParticipants"
                type="number"
                min="1"
                className="pill-input"
                placeholder="e.g. 10"
                required
                value={form.maxParticipants}
                onChange={(e) => updateField('maxParticipants', e.target.value)}
              />
            </div>
          </div>

          <div className="pill-row">
            <label htmlFor="trip-type">Trip Type :</label>
            <div className="pill-input-wrap">
              <select
                id="trip-type"
                name="tripType"
                className="pill-input"
                value={form.tripType}
                onChange={(e) => updateField('tripType', e.target.value)}
              >
                <option value="leisure">Leisure</option>
                <option value="beach">Beach</option>
                <option value="hill">Hill &amp; Nature</option>
                <option value="adventure">Adventure</option>
                <option value="cultural">Cultural</option>
                <option value="study">Study Tour</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
        </div>
      </div>

<<<<<<< HEAD
      <DestinationPicker
        key={form.destinationName}
        name={form.destinationName}
        pin={form.pin}
        onChange={(pin) => updateField('pin', pin)}
      />
=======
      {/* Trip Date & Public Holiday Checker (Member 2 - F8) */}
      <HolidayCheckBox startAt={form.startAt} endAt={form.endAt} />
>>>>>>> 3d65776514f3d1103cd33060a4f19117401d5bab

      {/* Optional Transport, Accommodation & Rules Section */}
      <fieldset className="details-fieldset">
        <legend>Transport, Accommodation &amp; Rules (Optional)</legend>
        <div className="two-col-grid">
          <div className="stacked-field">
            <label htmlFor="transport-mode">Transport Mode</label>
            <input
              id="transport-mode"
              type="text"
              className="pill-input"
              placeholder="e.g. AC Bus, Train"
              value={form.transportMode}
              onChange={(e) => updateField('transportMode', e.target.value)}
            />
          </div>

          <div className="stacked-field">
            <label htmlFor="accommodation-type">Accommodation Type</label>
            <input
              id="accommodation-type"
              type="text"
              className="pill-input"
              placeholder="e.g. Hotel, Cottage"
              value={form.accommodationType}
              onChange={(e) => updateField('accommodationType', e.target.value)}
            />
          </div>

          <div className="stacked-field">
            <label htmlFor="transport-summary">Transport Preview</label>
            <input
              id="transport-summary"
              type="text"
              className="pill-input"
              placeholder="General transport plan"
              value={form.transportSummary}
              onChange={(e) => updateField('transportSummary', e.target.value)}
            />
          </div>

          <div className="stacked-field">
            <label htmlFor="accommodation-summary">Accommodation Preview</label>
            <input
              id="accommodation-summary"
              type="text"
              className="pill-input"
              placeholder="General stay plan"
              value={form.accommodationSummary}
              onChange={(e) => updateField('accommodationSummary', e.target.value)}
            />
          </div>

          <div className="stacked-field" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="trip-rules">Trip Rules (one rule per line)</label>
            <textarea
              id="trip-rules"
              className="description-textarea"
              style={{ minHeight: '72px' }}
              placeholder={'Carry your student ID\nBe punctual at the meeting point'}
              value={form.rulesText}
              onChange={(e) => updateField('rulesText', e.target.value)}
            />
          </div>
        </div>
      </fieldset>

      {/* Trip Budget & Expense Calculator (F13) */}
      <fieldset className="details-fieldset">
        <legend>Trip Budget &amp; Expenses (Optional)</legend>
        <BudgetEditor
          currency={budgetCurrency}
          items={budgetItems}
          maxParticipants={form.maxParticipants}
          onChange={({ currency, items }) => {
            setBudgetCurrency(currency);
            setBudgetItems(items);
            setError('');
          }}
        />
      </fieldset>

      {/* Bottom Action Buttons */}
      <div className="form-actions">
        <button
          type="button"
          className="nav-btn"
          disabled={Boolean(saving)}
          onClick={() => submitTrip('draft')}
        >
          {saving === 'draft' ? <Loading>Saving draft…</Loading> : 'Save Draft'}
        </button>

        <button type="submit" className="btn-primary" disabled={Boolean(saving)}>
          {saving === 'upcoming' ? <Loading>Posting…</Loading> : 'POST'}
        </button>
      </div>
    </form>
  );
}
