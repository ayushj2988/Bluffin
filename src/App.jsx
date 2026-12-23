import { useEffect, useRef, useState } from 'react';
import { PHASES } from './game/constants';
import { describeError } from './services/errors';
import { RoomProvider, useRoom } from './hooks/useRoom';
import { VoiceProvider } from './hooks/useVoice';
import { DiscussionScreen, HomeScreen, JoinCreateScreen, LobbyScreen, ResultsScreen, RoleScreen, VotingScreen } from './screens';
import DevSwitcher from './dev/DevSwitcher';
import { InfoNotice, Notice, PixelButton, SceneBackground } from './components';
import Snowfall from 'react-snowfall';

const HOME = { name: 'home', mode: 'create' };

function Shell() {
  const { status, room, roomError, actions, busy, online } = useRoom();
  const [view, setView] = useState(HOME);
  const stageRef = useRef(null);

  const screenKey = status === 'in' ? room.phase : status === 'out' ? `${view.name}-${view.mode}` : status;

  // Reset scroll and move focus to the stage whenever the screen changes.
  useEffect(() => {
    window.scrollTo(0, 0);
    stageRef.current?.focus({ preventScroll: true });
  }, [screenKey]);

  // Once in a room, leaving returns to Home, not to the last form. stage
  useEffect(() => {
    if (status === 'in') setView(HOME);
  }, [status]);

  let screen;
  if (status === 'booting' || status === 'joining') {
    screen = (
      <section className="screen">
        <p className="lab" role="status">
          {status === 'booting' ? 'LOADING...' : 'ENTERING ROOM...'}
        </p>
      </section>
    );
  } else if (status === 'error') {
    screen = (
      <section className="screen">
        <Notice
          action={
            <PixelButton size="sm" variant="alt" onClick={actions.leave} busy={busy.leave} busyLabel="Leaving">
              Leave Room
            </PixelButton>
          }
        >
          {describeError(roomError) || 'Lost connection to the room.'}
        </Notice>
      </section>
    );
  } else if (status === 'out') {
    screen =
      view.name === 'join' ? (
        <JoinCreateScreen mode={view.mode} onBack={() => setView(HOME)} />
      ) : (
        <HomeScreen onCreate={() => setView({ name: 'join', mode: 'create' })} onJoin={() => setView({ name: 'join', mode: 'join' })} />
      );
  } else {
    screen = {
      [PHASES.LOBBY]: <LobbyScreen />,
      [PHASES.ROLE]: <RoleScreen />,
      [PHASES.DISCUSSION]: <DiscussionScreen />,
      [PHASES.VOTING]: <VotingScreen />,
      [PHASES.RESULTS]: <ResultsScreen />,
    }[room.phase];
  }

  return (
    <>
      <SceneBackground />
      <div style={{ height: '100vh', width: '100vw', background: '#1a202c', position: 'relative' }}>
        <Snowfall 
        color="#ffffff" 
        snowflakeCount={150} 
      />
      <main className="stage" ref={stageRef} tabIndex={-1}>
         <InfoNotice />
        {!online && status !== 'booting' && status !== 'error' ? (
          <Notice tone="info">Reconnecting...</Notice>
        ) : null}
        {screen}
      </main>
      {import.meta.env.DEV ? <DevSwitcher view={view} onView={setView} /> : null}
      </div>
    </>
  );
}

export default function App() {
  return (
    <RoomProvider>
      <VoiceProvider>
        <Shell />
      </VoiceProvider>
    </RoomProvider>
  );
}
