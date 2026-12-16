import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import api from '@/shared/utils/api';

export default function SitePoll() {
  const [polls, setPolls] = useState([]);
  const [selections, setSelections] = useState({});
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState({});

  useEffect(() => {
    api.get('/polls/public')
      .then(({ data }) => setPolls(data?.data || []))
      .catch(() => {});
  }, []);

  const submitVote = async (poll) => {
    const optionIndex = selections[poll._id] ?? poll.selectedOption;
    if (!Number.isInteger(optionIndex)) return;
    setErrors((current) => ({ ...current, [poll._id]: '' }));
    setSubmitting((current) => ({ ...current, [poll._id]: true }));
    try {
      const { data } = await api.post(`/polls/${poll._id}/vote`, { optionIndex });
      setPolls((current) => current.map((item) => (
        item._id === poll._id ? { ...item, ...data.data } : item
      )));
      setSelections((current) => ({ ...current, [poll._id]: optionIndex }));
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [poll._id]: error.response?.data?.error || 'Unable to save your vote. Please try again.',
      }));
    } finally {
      setSubmitting((current) => ({ ...current, [poll._id]: false }));
    }
  };

  if (!polls.length) return null;

  return (
    <section className="w-full border-b border-neutral-800 bg-neutral-900/90 px-4 py-4" aria-label="Community polls">
      <div className="mx-auto max-w-5xl space-y-3">
        {polls.map((poll) => (
          <article key={poll._id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
            <div className="flex items-start gap-2">
              <BarChart3 size={16} className="mt-0.5 shrink-0 text-pink-400" />
              <h2 className="text-sm font-semibold text-white">{poll.question}</h2>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {poll.options.map((option, index) => {
                const count = poll.voteCounts?.[index] || 0;
                const percentage = poll.totalVotes
                  ? Math.round((count / poll.totalVotes) * 100)
                  : 0;
                const selected = (selections[poll._id] ?? poll.selectedOption) === index;
                const hasVoted = Number.isInteger(poll.selectedOption);
                return (
                  <label
                    key={`${option}-${index}`}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                      selected
                        ? 'border-pink-500/60 bg-pink-500/10 text-white'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-300'
                    } ${!poll.canVote || submitting[poll._id] ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                  >
                    <input
                      type="radio"
                      name={`poll-${poll._id}`}
                      checked={selected}
                      disabled={!poll.canVote || hasVoted || submitting[poll._id]}
                      onChange={() => setSelections((current) => ({ ...current, [poll._id]: index }))}
                      className="accent-pink-500"
                    />
                    <span className="min-w-0 flex-1">{option}</span>
                    {poll.voteCounts && (
                      <span className="shrink-0 text-neutral-400">{count} ({percentage}%)</span>
                    )}
                  </label>
                );
              })}
            </div>

            {poll.voteCounts && (
              <p className="mt-2 text-[11px] text-neutral-500">
                {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'} · Results shown after voting
              </p>
            )}

            {poll.canVote && !Number.isInteger(poll.selectedOption) ? (
              <button
                type="button"
                onClick={() => submitVote(poll)}
                disabled={submitting[poll._id] || !Number.isInteger(selections[poll._id] ?? poll.selectedOption)}
                className="mt-3 rounded-lg bg-pink-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-pink-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting[poll._id] ? 'Saving…' : 'Vote'}
              </button>
            ) : Number.isInteger(poll.selectedOption) ? (
              <p className="mt-3 text-xs text-neutral-500">Your vote has been recorded and cannot be changed.</p>
            ) : (
              <p className="mt-3 text-xs text-neutral-500">Sign in to vote in this poll.</p>
            )}
            {errors[poll._id] && (
              <p className="mt-2 text-xs text-red-400" role="alert">{errors[poll._id]}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
