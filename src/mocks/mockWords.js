// MOCK word bank, for Stage 1 only. The real bank (12+ words per category) lives in functions/
// in Stage 2 and never ships in the client bundle. Hints: Easy specific, Medium category-level, Hard very vague.

const BANK = {
  Movies: [
    { word: 'Titanic', Easy: 'A huge ship, a famous love story and a very cold ocean.', Medium: 'It is a film, and a very famous one.', Hard: 'Something you might watch.' },
    { word: 'The Lion King', Easy: 'An animated story about a young cub who is meant to rule the savanna.', Medium: 'It is a movie that many people first watched as children.', Hard: 'Something you might watch.' },
    { word: 'Jurassic Park', Easy: 'A theme park where ancient giant reptiles escape and cause chaos.', Medium: 'It is a film, and it is part of a long series.', Hard: 'Something you might watch.' },
  ],
  Actors: [
    { word: 'Tom Hanks', Easy: 'An American actor who once played a stranded man talking to a volleyball.', Medium: 'A famous actor with a very long career.', Hard: 'A person many people recognize.' },
    { word: 'Shah Rukh Khan', Easy: 'An Indian film star known for romantic roles and an open-armed pose.', Medium: 'A famous actor with fans around the world.', Hard: 'A person many people recognize.' },
    { word: 'Zendaya', Easy: 'A young actress and singer who starred in a teen drama and a desert sci-fi saga.', Medium: 'A famous actor of the current generation.', Hard: 'Someone you might see on a poster.' },
  ],
  Cities: [
    { word: 'Paris', Easy: 'A European capital with a tall iron tower and a famous river.', Medium: 'A big city that many people travel to visit.', Hard: 'A place on the map.' },
    { word: 'Tokyo', Easy: 'A huge island-nation capital known for neon lights and bullet trains.', Medium: 'A big city with millions of people.', Hard: 'A place on the map.' },
    { word: 'Mumbai', Easy: 'A busy coastal city in India known for film studios and a seafront gateway.', Medium: 'A big city with millions of people.', Hard: 'A place on the map.' },
  ],
  Food: [
    { word: 'Pizza', Easy: 'A round baked dish with a crust, sauce and melted cheese, cut into slices.', Medium: 'It is something you can share with friends, and it is often served hot.', Hard: 'Something people often eat.' },
    { word: 'Sushi', Easy: 'Small rolls of rice and fish, often wrapped in seaweed and eaten with chopsticks.', Medium: 'A dish that many people order out.', Hard: 'Something people often eat.' },
    { word: 'Burger', Easy: 'A sandwich with a grilled patty, usually with cheese and a sesame bun.', Medium: 'A dish found at many fast food places.', Hard: 'Something people often eat.' },
  ],
  Animals: [
    { word: 'Elephant', Easy: 'The largest land animal, with a long trunk and big ears.', Medium: 'A large animal that lives in warm places.', Hard: 'A creature that lives somewhere on Earth.' },
    { word: 'Penguin', Easy: 'A black and white bird that cannot fly but swims very well.', Medium: 'An animal that prefers the cold.', Hard: 'A creature that lives somewhere on Earth.' },
    { word: 'Octopus', Easy: 'A sea creature with eight arms that can squeeze through tiny gaps.', Medium: 'An animal that lives in water.', Hard: 'A creature that lives somewhere on Earth.' },
  ],
  Sports: [
    { word: 'Cricket', Easy: 'A bat and ball game with wickets, overs and very long matches.', Medium: 'A team sport played outdoors.', Hard: 'A game people play.' },
    { word: 'Basketball', Easy: 'Players bounce a ball and shoot it through a hoop.', Medium: 'A team sport played with a ball.', Hard: 'A game people play.' },
    { word: 'Tennis', Easy: 'Two players hit a ball over a net with rackets on a court.', Medium: 'A sport that people love to watch on TV.', Hard: 'A game people play.' },
  ],
  Brands: [
    { word: 'Nike', Easy: 'A sportswear company whose logo is a curved tick.', Medium: 'A company you would find in a shopping mall.', Hard: 'Something with a name on it.' },
    { word: 'Netflix', Easy: 'A streaming service with a red logo, known for binge watching.', Medium: 'A company that offers entertainment.', Hard: 'Something with a name on it.' },
    { word: 'Coca-Cola', Easy: 'A fizzy soft drink with a red label, sold all over the world.', Medium: 'A company whose products sit in many fridges.', Hard: 'Something with a name on it.' },
  ],
};

export function pickWord(category, difficulty, rng = Math.random) {
  const pool = category === 'Random' ? Object.keys(BANK) : [category];
  const chosen = pool[Math.floor(rng() * pool.length)];
  const entries = BANK[chosen] ?? BANK.Food;
  const entry = entries[Math.floor(rng() * entries.length)];
  return { word: entry.word, hint: entry[difficulty] ?? entry.Medium, category: chosen };
}
