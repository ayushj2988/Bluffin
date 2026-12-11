import { useEffect, useState } from 'react';
import { Notice, Panel, PixelButton, PixelInput } from '../components';
import { LIMITS } from '../game/constants';
import { isValidCode, normalizeCode, normalizeName } from '../game/orderUtils';
import { describeError } from '../services/errors';
import { useRoom } from '../hooks/useRoom';

const NAME_KEY = 'imposter.name';
const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
};
const saveName = (n) => {
  try {
    localStorage.setItem(NAME_KEY, n);
  } catch {
    /* storage can be unavailable; the name is only a convenience */
  }
};

const CODE_ERRORS = ['not-found', 'room-full', 'already-started', 'invalid-code'];
const NAME_ERRORS = ['name-taken', 'invalid-name'];

export default function JoinCreateScreen({ mode, onBack }) {
  const { actions, busy, errors, clearError } = useRoom();
  const isJoin = mode === 'join';
  const key = isJoin ? 'join' : 'create';
  const [name, setName] = useState(readName);
  const [code, setCode] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    clearError('create');
    clearError('join');
  }, [mode, clearError]);

  const serverErr = errors[key];
  const nameError =
    (touched && !normalizeName(name) && 'Enter a name first.') || (NAME_ERRORS.includes(serverErr?.code) && describeError(serverErr)) || null;
  const codeError =
    (touched && isJoin && !isValidCode(code) && `Room codes are ${LIMITS.codeLength} characters.`) ||
    (CODE_ERRORS.includes(serverErr?.code) && describeError(serverErr)) ||
    null;
  const generalError = serverErr && !NAME_ERRORS.includes(serverErr.code) && !CODE_ERRORS.includes(serverErr.code) ? describeError(serverErr) : null;

  async function submit(e) {
    e.preventDefault();
    setTouched(true);
    const n = normalizeName(name);
    if (!n || (isJoin && !isValidCode(code))) return;
    saveName(n);
    if (isJoin) await actions.join({ code, name: n });
    else await actions.create({ name: n });
  }

  const title = isJoin ? 'Join Room' : 'Create Room';
  return (
    <section className="screen" aria-labelledby="join-title">
      <h2 id="join-title">{title}</h2>
      <Panel as="form" onSubmit={submit} noValidate>
        <PixelInput
          label="YOUR NAME"
          value={name}
          maxLength={LIMITS.nameMax}
          autoComplete="off"
          autoCapitalize="words"
          error={nameError}
          onChange={(e) => {
            setName(e.target.value);
            clearError(key);
          }}
        />
        {isJoin ? (
          <PixelInput
            label="ROOM CODE"
            className="code-input"
            placeholder="K7QX"
            value={code}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            error={codeError}
            onChange={(e) => {
              setCode(normalizeCode(e.target.value));
              clearError(key);
            }}
          />
        ) : null}
        {generalError ? (
          <div style={{ marginTop: 18 }}>
            <Notice>{generalError}</Notice>
          </div>
        ) : null}
        <div className="join-actions">
          <PixelButton type="submit" busy={busy[key]} busyLabel={isJoin ? 'Joining' : 'Creating'}>
            {title}
          </PixelButton>
          <PixelButton variant="alt" size="sm" onClick={onBack}>
            Back
          </PixelButton>
        </div>
      </Panel>
    </section>
  );
}
