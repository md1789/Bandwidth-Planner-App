import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  CapacityProfile,
  LocationMode,
  RecurrenceRule,
  ScheduleBlock,
} from '../../domain/entities/models';
import { recurrenceText } from '../../domain/recurrence/recurrence';
import { SegmentedToggle } from '../../components/forms/SegmentedToggle';
import { usePlannerStore } from '../../store/usePlannerStore';
import { toIsoDate } from '../../utils/dates';
import { PageTitle } from '../../routes/TaskViews';
import styles from '../../components/planner.module.css';

const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function ScheduleManager() {
  const { data, createBlock, updateBlock, removeBlock, setCapacityOverride } = usePlannerStore();
  const [params] = useSearchParams();
  const initialDate = params.get('date') ?? toIsoDate(new Date());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [repeat, setRepeat] = useState(false);
  const [freq, setFreq] = useState<RecurrenceRule['freq']>('weekly');
  const [interval, setIntervalValue] = useState(1);
  const [days, setDays] = useState<number[]>([2, 4]);
  const [monthMode, setMonthMode] = useState<RecurrenceRule['monthMode']>('day');
  const [monthDay, setMonthDay] = useState(1);
  const [seriesEnd, setSeriesEnd] = useState('');
  const [subtracts, setSubtracts] = useState(true);
  const [areaId, setAreaId] = useState('');
  const [locationMode, setLocationMode] = useState<LocationMode>('unspecified');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [overrideReserve, setOverrideReserve] = useState('');
  const [overrideMaximum, setOverrideMaximum] = useState('');
  if (!data) return null;
  const reset = () => {
    setEditingId(null);
    setTitle('');
    setDate(initialDate);
    setStart('09:00');
    setEnd('10:00');
    setRepeat(false);
    setFreq('weekly');
    setIntervalValue(1);
    setDays([2, 4]);
    setMonthMode('day');
    setMonthDay(1);
    setSeriesEnd('');
    setSubtracts(true);
    setAreaId('');
    setLocationMode('unspecified');
    setNotes('');
    setFormError(null);
  };
  const edit = (block: ScheduleBlock) => {
    setEditingId(block.id);
    setTitle(block.title);
    setDate(block.date ?? block.recurrence?.start ?? initialDate);
    setStart(block.start);
    setEnd(block.end);
    setRepeat(Boolean(block.recurrence));
    setFreq(block.recurrence?.freq ?? 'weekly');
    setIntervalValue(block.recurrence?.interval ?? 1);
    setDays(block.recurrence?.weekdays ?? [2, 4]);
    setMonthMode(block.recurrence?.monthMode ?? 'day');
    setMonthDay(block.recurrence?.monthDay ?? 1);
    setSeriesEnd(block.recurrence?.end ?? '');
    setSubtracts(block.subtractsCapacity);
    setAreaId(block.areaId ?? '');
    setLocationMode(block.locationMode);
    setNotes(block.notes);
    document.getElementById('schedule-editor')?.scrollIntoView({ behavior: 'smooth' });
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('Add a name for this commitment.');
      return;
    }
    if (end <= start) {
      setFormError(
        'Choose an end time later than the start time. Schedule blocks currently stay within one day.',
      );
      return;
    }
    if (repeat && seriesEnd && seriesEnd < date) {
      setFormError('The series end date cannot be earlier than its start date.');
      return;
    }
    const recurrence: RecurrenceRule | null = repeat
      ? {
          freq,
          interval,
          weekdays: freq === 'weekly' ? days : [],
          monthMode,
          monthDay,
          start: date,
          end: seriesEnd || null,
        }
      : null;
    const patch = {
      title: title.trim(),
      areaId: areaId || null,
      date: repeat ? null : date,
      recurrence,
      start,
      end,
      locationMode,
      subtractsCapacity: subtracts,
      notes,
    };
    try {
      if (editingId) await updateBlock(editingId, patch);
      else await createBlock(patch);
      reset();
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'This schedule block could not be saved.',
      );
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="Time that is already spoken for"
        title="Schedule"
        detail="Fixed commitments are not tasks."
      />
      <div className={styles.detailGrid}>
        <section>
          <div className={styles.sectionHeader}>
            <h2>Schedule blocks</h2>
            <span>{data.blocks.length}</span>
          </div>
          <div className={styles.card}>
            {data.blocks.map((block) => (
              <article className={styles.scheduleSeries} key={block.id}>
                <div className={styles.blockRow}>
                  <span>
                    {block.start}–{block.end}
                  </span>
                  <div>
                    <strong>{block.title}</strong>
                    <div className={styles.meta}>
                      {block.date && <span>{block.date}</span>}
                      {block.recurrence && <span>{recurrenceText(block.recurrence)}</span>}
                      <span>{block.locationMode}</span>
                      <span>{block.subtractsCapacity ? 'subtracts time' : 'context only'}</span>
                    </div>
                  </div>
                  <div className={styles.rowActions}>
                    <button onClick={() => edit(block)}>Edit</button>
                    <button
                      onClick={() => {
                        if (window.confirm('Delete this schedule series and all its exceptions?'))
                          void removeBlock(block.id);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {block.recurrence && <OccurrenceControls block={block} />}
              </article>
            ))}
            {!data.blocks.length && <div className={styles.empty}>No fixed commitments yet.</div>}
          </div>
        </section>
        <form
          id="schedule-editor"
          className={`${styles.card} ${styles.padded}`}
          onSubmit={(event) => void submit(event)}
        >
          <h2>{editingId ? 'Edit schedule series' : 'Add schedule block'}</h2>
          <label className={styles.field}>
            <span>Commitment</span>
            <input
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Class, appointment, commute…"
            />
          </label>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span>{repeat ? 'Series starts' : 'Date'}</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <label className={styles.field}>
              <span>
                Series ends <small>optional</small>
              </span>
              <input
                type="date"
                disabled={!repeat}
                value={seriesEnd}
                onChange={(event) => setSeriesEnd(event.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span>Starts</span>
              <input type="time" value={start} onChange={(event) => setStart(event.target.value)} />
            </label>
            <label className={styles.field}>
              <span>Ends</span>
              <input type="time" value={end} onChange={(event) => setEnd(event.target.value)} />
            </label>
            <label className={styles.field}>
              <span>Area</span>
              <select value={areaId} onChange={(event) => setAreaId(event.target.value)}>
                <option value="">No area</option>
                {data.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Location</span>
              <select
                value={locationMode}
                onChange={(event) => setLocationMode(event.target.value as LocationMode)}
              >
                <option value="unspecified">Not specified</option>
                <option value="home">Home</option>
                <option value="work">Work</option>
                <option value="campus">Campus</option>
                <option value="travel">Travel</option>
              </select>
            </label>
          </div>
          <fieldset className={styles.recurrence}>
            <legend>Repeat</legend>
            <SegmentedToggle
              ariaLabel="Make this a recurring series"
              checked={repeat}
              label="Make this a recurring series"
              description="Keep this as one recurring commitment"
              onChange={setRepeat}
            />
            {repeat && (
              <div className={styles.recurrenceOptions}>
                <div className={styles.formGrid}>
                  <label className={styles.field}>
                    <span>Frequency</span>
                    <select
                      value={freq}
                      onChange={(event) => setFreq(event.target.value as RecurrenceRule['freq'])}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </label>
                  <label className={styles.field}>
                    <span>Every</span>
                    <input
                      type="number"
                      min="1"
                      value={interval}
                      onChange={(event) =>
                        setIntervalValue(Math.max(1, Number(event.target.value)))
                      }
                    />
                  </label>
                </div>
                {freq === 'weekly' && (
                  <div className={styles.weekdays}>
                    {weekdayNames.map((name, index) => (
                      <button
                        type="button"
                        key={name}
                        aria-label={`Schedule on ${name}`}
                        aria-pressed={days.includes(index)}
                        onClick={() => {
                          const next = days.includes(index)
                            ? days.filter((day) => day !== index)
                            : [...days, index];
                          if (next.length) setDays(next);
                        }}
                      >
                        {name.slice(0, 1)}
                      </button>
                    ))}
                  </div>
                )}
                {freq === 'monthly' && (
                  <div className={styles.inlineCreate}>
                    <select
                      aria-label="Monthly recurrence mode"
                      value={monthMode}
                      onChange={(event) =>
                        setMonthMode(event.target.value as RecurrenceRule['monthMode'])
                      }
                    >
                      <option value="day">Numbered day</option>
                      <option value="last">Last day</option>
                    </select>
                    {monthMode === 'day' && (
                      <input
                        aria-label="Monthly day"
                        type="number"
                        min="1"
                        max="31"
                        value={monthDay}
                        onChange={(event) => setMonthDay(Number(event.target.value))}
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </fieldset>
          <label>
            <input
              type="checkbox"
              checked={subtracts}
              onChange={(event) => setSubtracts(event.target.checked)}
            />{' '}
            Subtract this from discretionary capacity
          </label>
          <label className={styles.field}>
            <span>Notes</span>
            <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          {formError && (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          )}
          <div className={styles.buttonRow}>
            {editingId && (
              <button type="button" onClick={reset}>
                Cancel edit
              </button>
            )}
            <button className={styles.primaryButton} type="submit">
              {editingId ? 'Save series' : 'Add block'}
            </button>
          </div>
        </form>
      </div>
      <CapacityProfilesEditor />
      <section className={`${styles.card} ${styles.padded} ${styles.section}`}>
        <h2>One-day capacity adjustment</h2>
        <p className={styles.quiet}>
          Leave a field blank to inherit it from the first matching profile.
        </p>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            <span>Date</span>
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label className={styles.field}>
            <span>Reserve minutes</span>
            <input
              type="number"
              min="0"
              value={overrideReserve}
              onChange={(event) => setOverrideReserve(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span>Maximum planned minutes</span>
            <input
              type="number"
              min="0"
              value={overrideMaximum}
              onChange={(event) => setOverrideMaximum(event.target.value)}
            />
          </label>
        </div>
        <button
          className={styles.button}
          onClick={() =>
            void setCapacityOverride({
              date,
              windowStart: null,
              windowEnd: null,
              reserveMin: overrideReserve ? Number(overrideReserve) : null,
              maxPlannedMin: overrideMaximum ? Number(overrideMaximum) : null,
              note: '',
            })
          }
        >
          Save adjustment
        </button>
      </section>
    </>
  );
}

function OccurrenceControls({ block }: { block: ScheduleBlock }) {
  const { data, setBlockException, removeBlockException } = usePlannerStore();
  const [date, setDate] = useState(block.recurrence?.start ?? toIsoDate(new Date()));
  const [showChange, setShowChange] = useState(false);
  const [title, setTitle] = useState(block.title);
  const [start, setStart] = useState(block.start);
  const [end, setEnd] = useState(block.end);
  const [subtracts, setSubtracts] = useState(block.subtractsCapacity);
  const existing = data?.blockExceptions.find(
    (exception) => exception.blockId === block.id && exception.date === date,
  );
  return (
    <details className={styles.occurrenceControls}>
      <summary>Manage an occurrence</summary>
      <div className={styles.inlineCreate}>
        <input
          aria-label={`Occurrence date for ${block.title}`}
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        {existing ? (
          <button onClick={() => void removeBlockException(block.id, date)}>
            Undo {existing.type}
          </button>
        ) : (
          <>
            <button
              onClick={() =>
                void setBlockException({ blockId: block.id, date, type: 'skip', patch: {} })
              }
            >
              Skip once
            </button>
            <button onClick={() => setShowChange(!showChange)}>Change once</button>
          </>
        )}
      </div>
      {showChange && !existing && (
        <div className={styles.advanced}>
          <label className={styles.field}>
            <span>Title</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span>Starts</span>
              <input type="time" value={start} onChange={(event) => setStart(event.target.value)} />
            </label>
            <label className={styles.field}>
              <span>Ends</span>
              <input type="time" value={end} onChange={(event) => setEnd(event.target.value)} />
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={subtracts}
              onChange={(event) => setSubtracts(event.target.checked)}
            />{' '}
            Subtract capacity for this occurrence
          </label>
          <button
            onClick={() =>
              void setBlockException({
                blockId: block.id,
                date,
                type: 'override',
                patch: { title, start, end, subtractsCapacity: subtracts },
              })
            }
          >
            Save one-time change
          </button>
        </div>
      )}
      {data?.blockExceptions
        .filter((exception) => exception.blockId === block.id)
        .map((exception) => (
          <div className={styles.meta} key={exception.id}>
            <span>
              {exception.date}: {exception.type}
            </span>
            <button onClick={() => void removeBlockException(block.id, exception.date)}>
              Undo
            </button>
          </div>
        ))}
    </details>
  );
}

function CapacityProfilesEditor() {
  const { data, createCapacityProfile } = usePlannerStore();
  const [name, setName] = useState('');
  if (!data) return null;
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    await createCapacityProfile({
      name: name.trim(),
      days: [1, 2, 3, 4, 5],
      windowStart: '17:00',
      windowEnd: '22:00',
      reserveMin: 45,
      maxPlannedMin: null,
      note: '',
    });
    setName('');
  };
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2>Capacity profiles</h2>
        <span>First matching profile wins</span>
      </div>
      <div className={styles.profileGrid}>
        {[...data.capacityProfiles]
          .sort((left, right) => left.position - right.position)
          .map((profile) => (
            <CapacityProfileCard
              profile={profile}
              only={data.capacityProfiles.length === 1}
              key={profile.id}
            />
          ))}
      </div>
      <form
        className={`${styles.card} ${styles.padded} ${styles.inlineCreate}`}
        onSubmit={(event) => void create(event)}
      >
        <input
          aria-label="New capacity profile name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New profile name"
        />
        <button type="submit">Create profile</button>
      </form>
    </section>
  );
}

function CapacityProfileCard({ profile, only }: { profile: CapacityProfile; only: boolean }) {
  const { updateCapacityProfile, deleteCapacityProfile, moveCapacityProfile } = usePlannerStore();
  const [draft, setDraft] = useState(profile);
  const patch = <K extends keyof CapacityProfile>(key: K, value: CapacityProfile[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const save = () => {
    void updateCapacityProfile(profile.id, {
      name: draft.name,
      days: draft.days,
      windowStart: draft.windowStart,
      windowEnd: draft.windowEnd,
      reserveMin: draft.reserveMin,
      maxPlannedMin: draft.maxPlannedMin,
      note: draft.note,
      position: draft.position,
    });
  };
  return (
    <article className={`${styles.card} ${styles.padded}`}>
      <label className={styles.field}>
        <span>Name</span>
        <input value={draft.name} onChange={(event) => patch('name', event.target.value)} />
      </label>
      <div className={styles.weekdays}>
        {weekdayNames.map((name, index) => (
          <button
            type="button"
            key={name}
            aria-label={`${draft.name} applies on ${name}`}
            aria-pressed={draft.days.includes(index)}
            onClick={() => {
              const next = draft.days.includes(index)
                ? draft.days.filter((day) => day !== index)
                : [...draft.days, index];
              if (next.length) patch('days', next);
            }}
          >
            {name.slice(0, 1)}
          </button>
        ))}
      </div>
      <div className={styles.formGrid}>
        <label className={styles.field}>
          <span>Window starts</span>
          <input
            type="time"
            value={draft.windowStart}
            onChange={(event) => patch('windowStart', event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Window ends</span>
          <input
            type="time"
            value={draft.windowEnd}
            onChange={(event) => patch('windowEnd', event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Reserve minutes</span>
          <input
            type="number"
            min="0"
            value={draft.reserveMin}
            onChange={(event) => patch('reserveMin', Number(event.target.value))}
          />
        </label>
        <label className={styles.field}>
          <span>Maximum planned</span>
          <input
            type="number"
            min="0"
            value={draft.maxPlannedMin ?? ''}
            onChange={(event) =>
              patch('maxPlannedMin', event.target.value ? Number(event.target.value) : null)
            }
          />
        </label>
      </div>
      <label className={styles.field}>
        <span>Note</span>
        <input value={draft.note} onChange={(event) => patch('note', event.target.value)} />
      </label>
      <div className={styles.buttonRow}>
        <button onClick={save}>Save</button>
        <button
          aria-label={`Move ${draft.name} up`}
          onClick={() => void moveCapacityProfile(profile.id, -1)}
        >
          ↑
        </button>
        <button
          aria-label={`Move ${draft.name} down`}
          onClick={() => void moveCapacityProfile(profile.id, 1)}
        >
          ↓
        </button>
        <button
          className={styles.dangerLink}
          disabled={only}
          title={only ? 'Keep at least one capacity profile' : ''}
          onClick={() => void deleteCapacityProfile(profile.id)}
        >
          Delete
        </button>
      </div>
    </article>
  );
}
