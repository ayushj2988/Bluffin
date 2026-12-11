import { PixelButton, Sprite } from '../components';

const CREW = ['teal', 'coral', 'gold', 'lilac'];

export default function HomeScreen({ onCreate, onJoin }) {
  return (
    <section className="screen" aria-labelledby="home-title">
      <h1 className="logo" id="home-title">
        IMPOSTER
      </h1>
      <p className="tag-line">One word. One liar. Talk it out and find who is faking.</p>
      <div className="home-crew" aria-hidden="true">
        {CREW.map((c, i) => (
          <Sprite key={c} color={c} size={i % 2 ? 56 : 48} />
        ))}
      </div>
      <div className="stack">
        <PixelButton onClick={onCreate}>Create Room</PixelButton>
        <PixelButton variant="alt" onClick={onJoin}>
          Join Room
        </PixelButton>
      </div>
    </section>
  );
}
