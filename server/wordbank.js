// Seed word bank. Lives only in functions/, never in the client bundle.
// Each row: [word, easy hint, medium hint, hard hint].
//   Easy   a fairly specific hint
//   Medium a category-level hint
//   Hard   a very vague hint
// A hint must never contain the word itself (checked by tests/wordbank.test.js).

const rows = (items) => items.map(([word, Easy, Medium, Hard]) => ({ word, hints: { Easy, Medium, Hard } }));

const WATCH = ['Something people watch.', 'Something many people have seen.', 'Something you might enjoy on a screen.'];
const PERSON = ['A person many people recognize.', 'Someone you might see on a poster.', 'A name many people know.'];
const PLACE = ['A place on the map.', 'Somewhere people live or visit.', 'A place with a name.'];
const EAT = ['Something people often eat.', 'Something you might eat today.', 'Something found in many kitchens.'];
const CREATURE = ['A creature that lives somewhere on Earth.', 'A living thing with a name.', 'Something you might see in a picture book.'];
const GAME = ['A game people play.', 'Something people do for fun and fitness.', 'An activity with rules.'];
const NAME = ['Something with a name on it.', 'Something many people have heard of.', 'A name you see in the street.'];
const v = (list, i) => list[i % list.length];

export const WORD_BANK = {
  Movies: rows([
    ['Titanic', 'A huge ship, a famous love story and a very cold ocean.', 'A movie set on a famous journey.', v(WATCH, 0)],
    ['The Lion King', 'An animated story about a young cub who must take his father\'s place.', 'A movie that many people first watched as children.', v(WATCH, 1)],
    ['Jurassic Park', 'A theme park where ancient giant reptiles escape and cause chaos.', 'A movie that is part of a long series.', v(WATCH, 2)],
    ['Frozen', 'An animated film about two royal sisters, a snowman and a song about letting go.', 'A movie that families watch together.', v(WATCH, 0)],
    ['Inception', 'A thriller about stealing secrets by entering people\'s dreams.', 'A movie that people argue about after watching.', v(WATCH, 1)],
    ['The Godfather', 'A crime saga about a powerful family and an offer that cannot be refused.', 'A movie that is often called a classic.', v(WATCH, 2)],
    ['Toy Story', 'An animated film where playthings come alive when nobody is looking.', 'A movie that began a long series.', v(WATCH, 0)],
    ['Sholay', 'An Indian action classic about two friends, a bandit and a village.', 'A movie that people still quote decades later.', v(WATCH, 1)],
    ['Harry Potter', 'A boy wizard, a school of magic and a scar shaped like lightning.', 'A movie that is part of a long series.', v(WATCH, 2)],
    ['The Matrix', 'A hacker learns that his world is a simulation and meets a man in black shades.', 'A movie with a famous twist.', v(WATCH, 0)],
    ['Finding Nemo', 'A worried clownfish crosses the ocean to find his lost son.', 'A movie that families watch together.', v(WATCH, 1)],
    ['Spider-Man', 'A teenager gets powers from a bite and swings between city buildings.', 'A movie about a hero in a costume.', v(WATCH, 2)],
  ]),
  Actors: rows([
    ['Tom Hanks', 'An American actor who once played a stranded man talking to a volleyball.', 'A famous actor with a very long career.', v(PERSON, 0)],
    ['Shah Rukh Khan', 'An Indian film star known for romantic roles and an open-armed pose.', 'A famous actor with fans around the world.', v(PERSON, 1)],
    ['Zendaya', 'A young actress and singer who starred in a teen drama and a desert sci-fi saga.', 'A famous actor of the current generation.', v(PERSON, 2)],
    ['Leonardo DiCaprio', 'An actor who finally won an Oscar for a film about surviving a bear attack.', 'A famous actor known for serious roles.', v(PERSON, 0)],
    ['Priyanka Chopra', 'An Indian actress who won a beauty pageant and then went global.', 'A famous actor who works on both sides of the world.', v(PERSON, 1)],
    ['Robert Downey Jr.', 'An actor who played a billionaire inventor in a metal suit.', 'A famous actor with a big comeback story.', v(PERSON, 2)],
    ['Amitabh Bachchan', 'A very tall Indian film legend with a deep voice and decades of hits.', 'A famous actor and a household name for generations.', v(PERSON, 0)],
    ['Emma Watson', 'A British actress who grew up playing a clever young witch on screen.', 'A famous actor who started very young.', v(PERSON, 1)],
    ['Dwayne Johnson', 'A former wrestler turned actor, known for raising one eyebrow.', 'A famous actor with a big, strong image.', v(PERSON, 2)],
    ['Deepika Padukone', 'An Indian actress who played a queen in several grand historical films.', 'A famous actor with a huge fan base.', v(PERSON, 0)],
    ['Will Smith', 'An actor who began as a rapper and starred as a fresh prince.', 'A famous actor who is also a singer.', v(PERSON, 1)],
    ['Scarlett Johansson', 'An actress who played a spy in a superhero team.', 'A famous actor in big action films.', v(PERSON, 2)],
  ]),
  Cities: rows([
    ['Paris', 'A European capital with a tall iron tower and a famous river.', 'A big city that many people travel to visit.', v(PLACE, 0)],
    ['Tokyo', 'A huge island-nation capital known for neon lights and bullet trains.', 'A big city with millions of people.', v(PLACE, 1)],
    ['Mumbai', 'A busy coastal Indian city known for film studios and a seafront gateway.', 'A big city with millions of people.', v(PLACE, 2)],
    ['New York', 'A city of skyscrapers, yellow taxis and a green statue in the harbor.', 'A big city that never seems to sleep.', v(PLACE, 0)],
    ['London', 'A capital with a famous clock tower, red buses and a river called the Thames.', 'A big city that many people travel to visit.', v(PLACE, 1)],
    ['Dubai', 'A desert city with the tallest tower in the world.', 'A modern city that is known for being new and shiny.', v(PLACE, 2)],
    ['Sydney', 'A harbor city with a sail-shaped opera house and a famous bridge.', 'A big city by the water.', v(PLACE, 0)],
    ['Rome', 'An ancient capital with a huge stone arena and many fountains.', 'A very old city with a lot of history.', v(PLACE, 1)],
    ['Cairo', 'A city on a great river, close to the old pyramids.', 'A very old city with a lot of history.', v(PLACE, 2)],
    ['Rio de Janeiro', 'A beach city with a giant statue of a man with open arms on a mountain.', 'A city people visit for the sun and the sea.', v(PLACE, 0)],
    ['Venice', 'A city built on water, where the streets are canals and people ride gondolas.', 'A city that looks like no other.', v(PLACE, 1)],
    ['Singapore', 'A tiny island nation known for clean streets and a ship-topped hotel.', 'A small but very busy place.', v(PLACE, 2)],
  ]),
  Food: rows([
    ['Pizza', 'A round baked dish with a crust, sauce and melted cheese, cut into slices.', 'It is something you can share with friends, and it is often served hot.', v(EAT, 0)],
    ['Sushi', 'Small rolls of rice and fish, often wrapped in seaweed and eaten with chopsticks.', 'A dish that many people order out.', v(EAT, 1)],
    ['Burger', 'A sandwich with a grilled patty, usually with cheese and a sesame bun.', 'A dish found at many fast food places.', v(EAT, 2)],
    ['Biryani', 'A fragrant layered rice dish with spices and meat or vegetables.', 'A dish that people often eat at celebrations.', v(EAT, 0)],
    ['Pasta', 'An Italian dish of boiled dough shapes served with sauce.', 'A dish that is often eaten for dinner.', v(EAT, 1)],
    ['Tacos', 'A folded tortilla with fillings like meat, salsa and lime.', 'A dish that is eaten by hand.', v(EAT, 2)],
    ['Ice Cream', 'A frozen sweet treat scooped into a cone or a cup.', 'A dessert that people love in hot weather.', v(EAT, 0)],
    ['Pancakes', 'Flat round cakes cooked on a pan and stacked with syrup.', 'A food that is popular at breakfast.', v(EAT, 1)],
    ['Samosa', 'A crispy fried triangle stuffed with spiced potatoes and peas.', 'A snack that is often eaten with chutney.', v(EAT, 2)],
    ['Chocolate', 'A sweet brown treat made from cocoa beans, sold in bars.', 'A sweet that many people cannot resist.', v(EAT, 0)],
    ['Popcorn', 'Kernels that burst open when heated, eaten at the cinema.', 'A snack that is eaten while watching something.', v(EAT, 1)],
    ['Noodles', 'Long thin strands of dough, boiled and slurped from a bowl.', 'A dish that is often eaten with chopsticks or a fork.', v(EAT, 2)],
  ]),
  Animals: rows([
    ['Elephant', 'The largest land animal, with a long trunk and big ears.', 'A large animal that lives in warm places.', v(CREATURE, 0)],
    ['Penguin', 'A black and white bird that cannot fly but swims very well.', 'An animal that prefers the cold.', v(CREATURE, 1)],
    ['Octopus', 'A sea creature with eight arms that can squeeze through tiny gaps.', 'An animal that lives in water.', v(CREATURE, 2)],
    ['Giraffe', 'A tall spotted animal with a very long neck.', 'A tall animal that lives in warm places.', v(CREATURE, 0)],
    ['Kangaroo', 'A hopping animal that carries its baby in a pouch.', 'An animal that is famous in one country.', v(CREATURE, 1)],
    ['Dolphin', 'A clever sea mammal that clicks, whistles and jumps over waves.', 'An animal that lives in water.', v(CREATURE, 2)],
    ['Owl', 'A night bird with huge eyes that can turn its head almost all the way around.', 'An animal that is awake when many others sleep.', v(CREATURE, 0)],
    ['Tiger', 'A big striped cat that lives in the jungle.', 'A wild animal that people are afraid of.', v(CREATURE, 1)],
    ['Panda', 'A black and white bear that eats bamboo all day.', 'A wild animal that people love.', v(CREATURE, 2)],
    ['Camel', 'A desert animal with humps that can go days without water.', 'An animal that lives in a hot, dry place.', v(CREATURE, 0)],
    ['Peacock', 'A bird with a huge, colorful fan of feathers.', 'An animal that is known for how it looks.', v(CREATURE, 1)],
    ['Crocodile', 'A big reptile with strong jaws that lurks in rivers.', 'A wild animal that people are afraid of.', v(CREATURE, 2)],
  ]),
  Sports: rows([
    ['Cricket', 'A bat and ball game with wickets, overs and very long matches.', 'A team sport played outdoors.', v(GAME, 0)],
    ['Basketball', 'Players bounce a ball and shoot it through a hoop.', 'A team sport played with a ball.', v(GAME, 1)],
    ['Tennis', 'Two players hit a ball over a net with rackets on a court.', 'A sport that people love to watch on TV.', v(GAME, 2)],
    ['Football', 'Two teams try to kick a ball into a net, and only one player may use his hands.', 'The most watched sport in the world.', v(GAME, 0)],
    ['Swimming', 'Moving through a pool as fast as you can, using strokes.', 'A sport that is played in water.', v(GAME, 1)],
    ['Badminton', 'Players hit a feathered shuttle over a high net.', 'A sport that is played with rackets.', v(GAME, 2)],
    ['Golf', 'Players hit a small ball into tiny holes across a large green course.', 'A sport that is played slowly and quietly.', v(GAME, 0)],
    ['Boxing', 'Two fighters wearing gloves face each other in a ring.', 'A sport with a lot of contact.', v(GAME, 1)],
    ['Hockey', 'Players use curved sticks to push a small ball or puck into a goal.', 'A team sport with sticks.', v(GAME, 2)],
    ['Volleyball', 'Two teams hit a ball over a high net without letting it touch the floor.', 'A team sport played with a ball.', v(GAME, 0)],
    ['Table Tennis', 'A tiny light ball is hit back and forth across a net on a surface in a room.', 'A sport that is played indoors with paddles.', v(GAME, 1)],
    ['Archery', 'Shooting arrows from a bow at a round target.', 'A sport that needs a steady hand.', v(GAME, 2)],
  ]),
  Brands: rows([
    ['Nike', 'A sportswear company whose logo is a curved tick.', 'A company you would find in a shopping mall.', v(NAME, 0)],
    ['Netflix', 'A streaming service with a red logo, known for binge watching.', 'A company that offers entertainment.', v(NAME, 1)],
    ['Coca-Cola', 'A fizzy soft drink with a red label, sold all over the world.', 'A company whose products sit in many fridges.', v(NAME, 2)],
    ['Apple', 'A tech company whose logo is a fruit with a bite taken out of it.', 'A company that makes things you carry in your pocket.', v(NAME, 0)],
    ['McDonald\'s', 'A fast food chain with golden arches.', 'A company with restaurants in almost every country.', v(NAME, 1)],
    ['Google', 'A company whose name became a verb for looking things up online.', 'A company you probably use every day.', v(NAME, 2)],
    ['Amazon', 'An online store that delivers packages with a smile printed on the box.', 'A company that sells almost everything.', v(NAME, 0)],
    ['Tesla', 'An electric car company led by a famous billionaire.', 'A company that makes machines for the road.', v(NAME, 1)],
    ['Adidas', 'A sportswear brand with three stripes.', 'A company you would find in a shopping mall.', v(NAME, 2)],
    ['Starbucks', 'A coffee chain with a green logo of a mermaid.', 'A company where people queue in the morning.', v(NAME, 0)],
    ['Spotify', 'A music streaming app with a green circle logo.', 'A company that is on many phones.', v(NAME, 1)],
    ['IKEA', 'A furniture store with flat-pack boxes and a blue and yellow building.', 'A company you can easily get lost in.', v(NAME, 2)],
  ]),
};

export const CATEGORIES = [...Object.keys(WORD_BANK), 'Random'];
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

/** Pick one word. Random draws from every category. Returns { word, hint, category }. */
export function pickWord(category, difficulty, rng = Math.random) {
  const pool = category === 'Random' ? Object.keys(WORD_BANK) : [category];
  const chosen = pool[Math.floor(rng() * pool.length)];
  const entries = WORD_BANK[chosen];
  if (!entries) throw new Error(`Unknown category: ${category}`);
  const entry = entries[Math.floor(rng() * entries.length)];
  return { word: entry.word, hint: entry.hints[difficulty] ?? entry.hints.Medium, category: chosen };
}
