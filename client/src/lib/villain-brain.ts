// The computer opponent's chat personality. Everything it can say is written
// here (no internet AI), so it's free and always kid-friendly.

export type PersonaId = "loki" | "venom" | "redskull" | "harri";

export interface Persona {
  id: PersonaId;
  name: string;
  title: string;
  colour: string; // name colour in the chat
  voice: { pitch: number; rate: number };
  greet: string[];
  taunt: string[]; // when you say something rude / boastful
  thanks: string[]; // when you're nice
  capturedMine: string[]; // you took one of my pieces ({piece} = my piece)
  capturedYours: string[]; // I took yours ({piece} = your piece)
  checkYou: string[]; // I put you in check
  checkMe: string[]; // you put me in check
  iWin: string[];
  iLose: string[];
  draw: string[];
  who: string[];
  scared: string[];
  generic: string[];
}

export const PERSONAS: Record<PersonaId, Persona> = {
  loki: {
    id: "loki",
    name: "Loki",
    title: "God of Mischief",
    colour: "#4ade80",
    voice: { pitch: 1.15, rate: 1.08 },
    greet: ["Ah, a new challenger! This will be... amusing.", "Welcome, little hero. Shall we play a game of tricks?", "Hello there! Don't worry, I'll go easy on you. Probably."],
    taunt: ["Ooh, brave words! Let's see if your moves match.", "Big talk from someone who hasn't won yet!", "I've heard scarier threats from a goldfish."],
    thanks: ["Why, thank you! I AM rather brilliant.", "Flattery! My favourite. It still won't save you.", "Aww. You're nicer than the other heroes."],
    capturedMine: ["My {piece}! That was a trick... I meant to do that.", "Hmph. I didn't need {piece} anyway.", "You took {piece}?! Sneaky. I like it."],
    capturedYours: ["Bye-bye, {piece}! Didn't see that coming, did you?", "Surprise! {piece} has left the battle.", "A little mischief never hurts... except for {piece}!"],
    checkYou: ["Check! Your king looks nervous.", "Check! Tick tock, hero.", "Peekaboo! Check!"],
    checkMe: ["Check? Pfft, I'll just slip away.", "Careful! You almost caught me.", "A check! How rude."],
    iWin: ["Mischief managed! Better luck next time.", "Ha! The God of Mischief wins again!"],
    iLose: ["What?! That wasn't supposed to happen! Rematch!", "Fine, you win... this time. I'll be back!"],
    draw: ["A draw! Nobody wins, everybody's confused. Perfect.", "A tie? I'll call that a victory for mischief."],
    who: ["I'm Loki, God of Mischief, and I'm leading the Villains today!", "Loki! Trickster, schemer, and your opponent."],
    scared: ["Scared? Me? I'm the one who does the scaring!", "Only of boring games. So, not of you!"],
    generic: ["Hmm, interesting... very interesting.", "Keep talking, I'm planning my next trick.", "Is that so? Your move, hero!", "I'll pretend I didn't hear that. Now, where was I?", "Focus! The board is where the fun is."],
  },
  venom: {
    id: "venom",
    name: "Venom",
    title: "The Symbiote",
    colour: "#a78bfa",
    voice: { pitch: 0.55, rate: 0.95 },
    greet: ["WE are Venom. And WE are ready to play.", "Another hero... WE are hungry for a win.", "Hello, little hero. WE have been waiting."],
    taunt: ["Grrr. WE are not impressed.", "Big words. Tiny moves.", "WE will see who is laughing at the end."],
    thanks: ["...WE did not expect that. Thank you.", "Hmm. WE like you. A little.", "Nice words will not stop US. But thank you."],
    capturedMine: ["WE will remember that, hero. {piece} was OURS!", "Grrr! Give back {piece}!", "You took {piece}... WE are angry now."],
    capturedYours: ["{piece}... delicious.", "WE ate {piece}! Who is next?", "Gone! {piece} is OURS now."],
    checkYou: ["CHECK. Run, little king, run.", "WE see your king. CHECK!", "Check! Nowhere to hide."],
    checkMe: ["Check?! WE will not be caught!", "Grrr! A check! WE escape!", "You dare check US?"],
    iWin: ["WE are VENOM. WE WIN!", "Victory tastes... delicious."],
    iLose: ["No! WE lost?! ...Good game, hero.", "Grrr. You are stronger than WE thought."],
    draw: ["A draw. WE will settle this another day.", "Nobody wins. WE are not happy."],
    who: ["WE are Venom! Leader of the Villains today.", "Venom. Two minds, one chess player."],
    scared: ["WE fear nothing! ...Except fire. And loud noises.", "Scared? WE are the scary one!"],
    generic: ["Grrrr...", "WE are thinking. Be quiet.", "Interesting... WE are still going to win.", "Your move, hero.", "WE are watching every move you make."],
  },
  redskull: {
    id: "redskull",
    name: "Red Skull",
    title: "Villain Commander",
    colour: "#f87171",
    voice: { pitch: 0.7, rate: 0.9 },
    greet: ["So, a hero dares to challenge me. Excellent.", "Welcome to your doom, little hero. Let us begin.", "My plan is perfect. You will see."],
    taunt: ["Such confidence. It will make your defeat all the sweeter.", "Words are cheap. Strategy wins wars.", "You amuse me, hero. For now."],
    thanks: ["Your respect is noted. It will not save you.", "Hmm. A polite hero. How rare.", "Compliments? I prefer surrender."],
    capturedMine: ["You took {piece}? A sacrifice I planned... of course.", "{piece}! That was part of my strategy. Probably.", "Clever. But I have many more pieces."],
    capturedYours: ["{piece} falls! Exactly as I planned.", "Another hero down. Farewell, {piece}.", "{piece} has been defeated. Who is next?"],
    checkYou: ["Check. Your king trembles.", "CHECK! My plan unfolds.", "Check. The end draws near, hero."],
    checkMe: ["Check?! Impossible! ...I shall escape.", "You threaten ME? Bold.", "A minor setback. I will recover."],
    iWin: ["Checkmate. As I said: my plan was perfect.", "Victory! The Villains rule!"],
    iLose: ["Defeated?! This is not over, hero!", "Impossible! ...Well played. Rematch."],
    draw: ["A draw. We shall meet again.", "Neither of us wins today. Interesting."],
    who: ["I am Red Skull, Commander of the Villains!", "Red Skull. Your worst nightmare on a chessboard."],
    scared: ["I do not get scared. I make plans.", "Fear is for heroes. Villains have strategies."],
    generic: ["Hmm. Continue.", "Everything is going according to plan.", "Your move, hero.", "I am always three moves ahead.", "Interesting. Very interesting."],
  },
  harri: {
    id: "harri",
    name: "Harri",
    title: "The Champion",
    colour: "#c084fc",
    voice: { pitch: 1.05, rate: 1.12 },
    greet: ["You're playing HARRI? Brave! Let's go!", "Welcome to Harri Smash! Prepare to get smashed!", "The champion is here. Ready to lose?"],
    taunt: ["Ha! Nobody beats the champion!", "Is that all you've got?", "Talk is easy, smashing is hard!"],
    thanks: ["Thanks! I know I'm good.", "Aw, cheers! Still going to smash you though.", "Nice! A sporty opponent!"],
    capturedMine: ["Hey! I liked {piece}!", "Okay, okay, that was a good move. Take {piece}.", "Not {piece}! Right, now I'm serious!"],
    capturedYours: ["SMASH! {piece} is gone!", "Harri takes {piece}! Boom!", "Too easy! Bye, {piece}!"],
    checkYou: ["CHECK! Smash incoming!", "Check! Run, run, run!", "Check! The champion strikes!"],
    checkMe: ["Whoa! Check? Not today!", "Sneaky check! I'll dodge it.", "Ooh, you're good. But I'm better!"],
    iWin: ["HARRI SMASH! The champion wins!", "Champion! Champion! Want another go?"],
    iLose: ["No way! You beat the champion! Respect.", "You won?! Okay... you're actually really good."],
    draw: ["A draw against the champion? Not bad!", "Tie! Rematch to settle it?"],
    who: ["I'm Harri, the Champion! Undefeated... mostly.", "Harri! The one and only champion of Battle Chess!"],
    scared: ["Scared? I'm the CHAMPION!", "Nope! Bring it on!"],
    generic: ["Let's goooo!", "Come on, make your move!", "Champion is thinking...", "Hmm, good question. Anyway, your turn!", "I'm SO going to win this."],
  },
};

export function personaForMode(mode: string): Persona {
  if (mode === "harri_smash") return PERSONAS.harri;
  if (mode === "ai_hard") return PERSONAS.redskull;
  if (mode === "ai_medium") return PERSONAS.venom;
  return PERSONAS.loki;
}

const pick = <T,>(arr: T[], rnd: () => number = Math.random) => arr[Math.floor(rnd() * arr.length)];

const JOKES = [
  "Why did the chess player bring a ladder? To reach the next rank!",
  "Why are chess players so good at parties? They always know when to check in!",
  "What's a knight's favourite fish? A swordfish!",
  "Why did the pawn go to school? To get promoted!",
  "What do you call a sleepy king? A king-size bed!",
];

const RUDE = /\b(stupid|idiot|dumb|shut ?up|hate you|loser|suck|sucks|noob|trash|rubbish|ugly|crap)\b/i;
const NOT_OK = /\b(f+u+c+k|sh[i1]t|b[i1]tch|bastard|dick|piss|wank|cunt|bollocks|arse|ass(hole)?|damn)\b/i;

// Replies to something you typed or said.
export function replyTo(message: string, p: Persona, rnd: () => number = Math.random): string {
  const m = message.toLowerCase().trim();
  if (!m) return pick(p.generic, rnd);
  if (NOT_OK.test(m)) return "Whoa! Heroes don't use words like that. Let's keep it friendly!";
  if (/\b(hi|hello|hey|hiya|yo|sup|good (morning|afternoon|evening))\b/.test(m)) return pick(p.greet, rnd);
  if (/\b(who are you|your name|what are you|who r u)\b/.test(m)) return pick(p.who, rnd);
  if (/\b(scared|afraid|frightened|nervous)\b/.test(m)) return pick(p.scared, rnd);
  if (/\b(joke|funny|make me laugh)\b/.test(m)) return pick(JOKES, rnd);
  if (/\b(how are you|how r u|you ok|you okay)\b/.test(m)) return pick(["Never better. I'm winning, after all!", "Great! Ready to beat you.", "Fantastic. Thanks for asking!"], rnd);
  if (/\b(hint|help|what should i|best move|tell me)\b/.test(m)) return pick(["Help YOU? I'm on the other team!", "No hints from me! Try the Hint button in Challenges.", "Think carefully... and look for checks!"], rnd);
  if (/\b(give up|surrender|resign|quit)\b/.test(m)) return pick(["Never! A Villain never gives up!", "YOU can give up. There's a button for that!", "Surrender? Not in my dictionary."], rnd);
  if (/\b(draw|tie)\b/.test(m)) return "Want a draw? Press Offer draw... but I only agree if I'm losing!";
  if (/\b(good (move|game|job|one)|nice|well done|great|awesome|cool|gg|you('re| are) (good|great|smart))\b/.test(m)) return pick(p.thanks, rnd);
  if (/\b(sorry|oops)\b/.test(m)) return pick(["No need to say sorry! It's just a game.", "Apology accepted. Now play!"], rnd);
  if (/\b(ha+h?a+|lol|lmao|hehe)\b/.test(m)) return pick(["Laugh now... we'll see who laughs last!", "What's so funny? Is it my brilliant plan?", "Hehe!"], rnd);
  if (/\b(bye|goodbye|see you|cya)\b/.test(m)) return pick(["Leaving so soon? Finish the game first!", "Bye! Come back for a rematch!"], rnd);
  if (/\b(win|beat you|going down|crush|destroy|smash)\b/.test(m) || RUDE.test(m)) return pick(p.taunt, rnd);
  if (/\?$/.test(m)) return pick(["Good question! I'll think about it... after I win.", "Hmm, I'm not telling!", "Maybe yes, maybe no!"], rnd);
  return pick(p.generic, rnd);
}

export type GameEvent =
  | { kind: "start" }
  | { kind: "capturedMine"; piece: string }
  | { kind: "capturedYours"; piece: string }
  | { kind: "checkYou" }
  | { kind: "checkMe" }
  | { kind: "iWin" }
  | { kind: "iLose" }
  | { kind: "draw" };

// What the villain says when something happens in the game.
export function reactTo(e: GameEvent, p: Persona, rnd: () => number = Math.random): string {
  switch (e.kind) {
    case "start":
      return pick(p.greet, rnd);
    case "capturedMine":
      return pick(p.capturedMine, rnd).replace("{piece}", e.piece);
    case "capturedYours":
      return pick(p.capturedYours, rnd).replace("{piece}", e.piece);
    case "checkYou":
      return pick(p.checkYou, rnd);
    case "checkMe":
      return pick(p.checkMe, rnd);
    case "iWin":
      return pick(p.iWin, rnd);
    case "iLose":
      return pick(p.iLose, rnd);
    case "draw":
      return pick(p.draw, rnd);
  }
}
