import { useCallback, useEffect, useState } from 'react';
import { askTripQuestion, deleteTripQuestion, getTripQuestions, replyToTripQuestion } from '../api/tripApi';
import { useLiveTrips } from '../hooks/useRemoteData';
import { formatDateTime } from '../utils/format';
import Loading from './Loading';
import './tripQuestions.css';

const MAX_QUESTION = 500;
const MAX_REPLY = 1000;

function QuestionItem({ tripId, question, isHost, onChanged }) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleReply(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await replyToTripQuestion(tripId, question._id, replyText.trim());
      setReplyText('');
      setReplyOpen(false);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this question?')) return;
    setBusy(true);
    setError('');
    try {
      await deleteTripQuestion(tripId, question._id);
      onChanged();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <li className="qa-item">
      <div className="qa-item__head">
        <span className="qa-avatar" aria-hidden="true">
          {question.asker.displayName.charAt(0).toUpperCase()}
        </span>
        <div className="qa-item__meta">
          <strong>
            {question.asker.displayName}
            {question.isMine && <span className="qa-tag">You</span>}
          </strong>
          <span>
            {question.asker.university ? `${question.asker.university} · ` : ''}
            {formatDateTime(question.createdAt)}
          </span>
        </div>
        {(question.isMine || isHost) && (
          <button type="button" className="qa-link qa-link--danger" disabled={busy} onClick={handleDelete}>
            Delete
          </button>
        )}
      </div>

      <p className="qa-item__text">{question.text}</p>

      {question.replies.length > 0 ? (
        <ul className="qa-replies">
          {question.replies.map((reply) => (
            <li key={reply._id} className="qa-reply">
              <span className="qa-reply__who">
                {reply.authorName}
                {reply.isHost && <span className="qa-tag qa-tag--host">Host</span>}
                <span className="qa-reply__time">{formatDateTime(reply.createdAt)}</span>
              </span>
              <p>{reply.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="qa-waiting">Waiting for the host to reply.</p>
      )}

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {isHost && !replyOpen && (
        <button type="button" className="qa-link" onClick={() => setReplyOpen(true)}>
          {question.replies.length ? 'Add another reply' : 'Reply'}
        </button>
      )}

      {isHost && replyOpen && (
        <form className="qa-form qa-form--reply" onSubmit={handleReply}>
          <label htmlFor={`reply-${question._id}`} className="visually-hidden">
            Your reply
          </label>
          <textarea
            id={`reply-${question._id}`}
            className="description-textarea qa-textarea"
            maxLength={MAX_REPLY}
            placeholder="Write a public reply…"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            autoFocus
          />
          <div className="qa-form__actions">
            <button type="button" className="nav-btn" disabled={busy} onClick={() => setReplyOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary btn-primary--small" disabled={busy || !replyText.trim()}>
              {busy ? 'Posting…' : 'Post Reply'}
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

export default function TripQuestions({ trip }) {
  const loadQuestions = useCallback(() => getTripQuestions(trip._id), [trip._id]);
  const { data, loading, error, refresh } = useLiveTrips(loadQuestions);
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [notice, setNotice] = useState('');
  const [postError, setPostError] = useState('');

  useEffect(() => {
    if (data && window.location.hash === '#questions') {
      document.getElementById('questions')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [data]);

  async function handleAsk(event) {
    event.preventDefault();
    setPosting(true);
    setNotice('');
    setPostError('');
    try {
      const result = await askTripQuestion(trip._id, text.trim());
      setText('');
      setNotice(result.message);
      refresh();
    } catch (err) {
      setPostError(err.message);
    } finally {
      setPosting(false);
    }
  }

  const questions = data?.questions || [];
  const trimmed = text.trim();

  return (
    <section className="detail-card qa" id="questions" aria-labelledby="qa-title">
      <h2 id="qa-title">Questions &amp; Answers</h2>
      {!data?.isHost && (
        <p className="qa-intro">
          Ask the host anything before you join. Questions and the host&apos;s replies are public to all students.
        </p>
      )}

      {data?.canAsk && (
        <form className="qa-form" onSubmit={handleAsk}>
          <label htmlFor="qa-question" className="visually-hidden">
            Your question
          </label>
          <textarea
            id="qa-question"
            className="description-textarea qa-textarea"
            maxLength={MAX_QUESTION}
            placeholder="e.g. Is the bus AC? Can I bring a friend from another university?"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="qa-form__actions">
            <span className="qa-count">
              {text.length}/{MAX_QUESTION}
            </span>
            <button type="submit" className="btn-primary btn-primary--small" disabled={posting || trimmed.length < 5}>
              {posting ? 'Posting…' : 'Ask Question'}
            </button>
          </div>
        </form>
      )}

      {data?.isHost && (
        <p className="qa-intro">You are the host. Students&apos; questions appear here, and you get notified of each one.</p>
      )}

      {notice && (
        <div className="alert alert--success" role="status">
          {notice}
        </div>
      )}
      {postError && (
        <div className="alert alert--error" role="alert">
          {postError}
        </div>
      )}
      {error && (
        <div className="alert alert--error" role="alert">
          {error}{' '}
          <button type="button" className="nav-btn" onClick={refresh}>
            Retry
          </button>
        </div>
      )}

      {loading && !data && <Loading>Loading questions…</Loading>}

      {data && questions.length === 0 && <p className="qa-waiting">No questions yet. Be the first to ask.</p>}

      {questions.length > 0 && (
        <ul className="qa-list">
          {questions.map((question) => (
            <QuestionItem
              key={question._id}
              tripId={trip._id}
              question={question}
              isHost={data.isHost}
              onChanged={refresh}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
