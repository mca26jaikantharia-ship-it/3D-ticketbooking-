export type StadiumSfxCue = 'crowd-roar' | 'bat-six' | 'wicket-roar' | 'dhol-chant';

export interface CommentaryLine {
  speaker: 'Ravi' | 'Harsha';
  style: string;
  text: string;
}

export interface CommentaryMoment {
  id: string;
  label: string;
  ticker: string;
  sfxBefore?: StadiumSfxCue;
  sfxAfter?: StadiumSfxCue;
  lines: CommentaryLine[];
}

export const MATCH_COMMENTARY_MOMENTS: Record<string, CommentaryMoment[]> = {
  'ind-aus-t20': [
    {
      id: 'ind-aus-welcome',
      label: 'LIVE · MOTERA WALK-IN',
      ticker:
        'Welcome to the Narendra Modi Stadium! 132,000 fans roaring under the Motera floodlights for India vs Australia!',
      sfxBefore: 'dhol-chant',
      sfxAfter: 'crowd-roar',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Booming, electrifying veteran Indian cricket lead broadcaster with authentic Indian English accent, full stadium energy and dramatic cadence',
          text: 'Ravi: Welcome to the colosseum of world cricket, the Narendra Modi Stadium in Ahmedabad! <breath> One hundred and thirty two thousand fans painted in blue, and you can feel the concrete shaking beneath your feet for this fifth T20 decider between India and Australia!',
        },
        {
          speaker: 'Harsha',
          style:
            'Warm, poetic, articulate Indian cricket co-commentator with authentic Indian English accent, smiling awe and crisp timing',
          text: "Harsha: |yeah| Just listen to that noise, Ravi! <laugh> Under these majestic ring floodlights in Motera, every single seat in the house feels like the centre of the universe. Pick your vantage point quickly, because the bowler is at the top of his mark!",
        },
      ],
    },
    {
      id: 'ind-aus-six',
      label: 'MASSIVE SIX · ADANI STAND',
      ticker:
        'CRACK! Down the ground, out of the ground! That has gone like a tracer bullet into the Adani Pavilion!',
      sfxBefore: 'bat-six',
      sfxAfter: 'crowd-roar',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Explosive, soaring Indian cricket commentator calling a huge six with passionate Indian English voice and ecstatic crescendo',
          text: 'Ravi: OH! WHAT A SHOT! HE HAS TONKED THAT OUT OF THE PARK! <breath> Down the ground, straight into the Adani Pavilion like a tracer bullet! Ninety eight metres of pure Indian timing!',
        },
        {
          speaker: 'Harsha',
          style:
            'Delighted, eloquent Indian cricket analyst with authentic Indian English accent, chuckling in disbelief',
          text: 'Harsha: <laugh> |oh| That sound off the sweet spot of the willow echoed all the way to the Sabarmati riverfront! If you are sitting in the lower bowl tonight, keep your hands ready for a catch!',
        },
      ],
    },
    {
      id: 'ind-aus-wicket',
      label: 'BOWLED HIM! · MOTERA ERUPTS',
      ticker:
        'CLEAN BOWLED! Toe-crushing yorker at 144 kmph — the LED bails light up and Ahmedabad explodes!',
      sfxBefore: 'wicket-roar',
      sfxAfter: 'dhol-chant',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'High-voltage Indian cricket broadcaster roaring with pure excitement on a clean-bowled yorker',
          text: 'Ravi: BOWLED HIM! RIGHT THROUGH THE GATE! <breath> A toe-crushing yorker right at the base of off stump, the LED bails flash bright orange, and Motera has gone absolutely berserk!',
        },
        {
          speaker: 'Harsha',
          style:
            'Thrilled, observant Indian cricket co-commentator with authentic Indian English accent',
          text: 'Harsha: |yeah| Unplayable! From right behind the bowler’s arm in the North Stand, you could see that late tail-in from a mile away. Listen to the dhol drums rolling around the upper tier now!',
        },
      ],
    },
    {
      id: 'ind-aus-thriller',
      label: 'LAST OVER THRILLER',
      ticker:
        'Twelve needed off the final over — chants of INDIA! INDIA! thunder across all 12 stands!',
      sfxBefore: 'dhol-chant',
      sfxAfter: 'crowd-roar',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Intense, dramatic Indian cricket commentator building tension in the final over of a thriller',
          text: 'Ravi: Twelve runs needed off the final over! <breath> Every single fan across the upper and lower tiers is on their feet, phone flashlights glowing, chanting India, India at the top of their lungs!',
        },
        {
          speaker: 'Harsha',
          style:
            'Poetic, emotional Indian cricket broadcaster savoring a classic matchday moment',
          text: 'Harsha: |mhm| Nights like this are why cricket in India is not just a sport, it is a festival. What a stadium, what an atmosphere here in Ahmedabad!',
        },
      ],
    },
  ],
  'gt-mi-ipl': [
    {
      id: 'gt-mi-welcome',
      label: 'LIVE · IPL BLOCKBUSTER',
      ticker:
        'Aava De! Home fortress Ahmedabad is electric for Gujarat Titans vs Mumbai Indians!',
      sfxBefore: 'dhol-chant',
      sfxAfter: 'crowd-roar',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Booming, energetic Indian IPL lead commentator with authentic Indian English accent and festive flair',
          text: 'Ravi: Aava De, Ahmedabad! <breath> Welcome live to the Narendra Modi Stadium for an absolute IPL blockbuster — Gujarat Titans taking on Mumbai Indians in front of a sea of navy blue and gold!',
        },
        {
          speaker: 'Harsha',
          style:
            'Charming, lively Indian cricket co-commentator with authentic Indian English accent',
          text: 'Harsha: |yeah| <laugh> There is nothing quite like an IPL night in Motera, Ravi! The floodlights are humming, the Gujarat dhol is pounding, and the batters are walking out to a thunderous roar!',
        },
      ],
    },
    {
      id: 'gt-mi-six',
      label: 'MAXIMUM! · SIX-HITTING ZONE',
      ticker:
        'PICKED UP OVER MID-WICKET! Sails deep into the South-East Six-Hitting Zone for a massive IPL maximum!',
      sfxBefore: 'bat-six',
      sfxAfter: 'crowd-roar',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Explosive Indian IPL commentator shouting over a massive crowd roar on a colossal six',
          text: 'Ravi: HIGH, HANDSOME, AND INTO THE SECOND TIER! <breath> That is a monstrous six over deep mid-wicket! Right into the South-East stands — the Gujarat crowd is dancing in the aisles!',
        },
        {
          speaker: 'Harsha',
          style:
            'Amazed Indian cricket analyst chuckling at the power hitting',
          text: 'Harsha: <laugh> |oh| Pure wristwork! He picked the length in a heartbeat and deposited it twenty rows deep. That is why every fan wants a seat in that mid-wicket zone!',
        },
      ],
    },
    {
      id: 'gt-mi-wicket',
      label: 'GOT HIM! · HUGE BREAKTHROUGH',
      ticker:
        'CAUGHT AT DEEP COVER! Electric fielding on the Motera boundary cushion — the Titans erupt!',
      sfxBefore: 'wicket-roar',
      sfxAfter: 'dhol-chant',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Electrifying Indian cricket broadcaster calling a dramatic boundary catch',
          text: 'Ravi: IN THE AIR, AND TAKEN RIGHT ON THE BOUNDARY CUSHION! <breath> What composure under the Motera sky! The dugout is on its feet and Ahmedabad is roaring!',
        },
        {
          speaker: 'Harsha',
          style:
            'Crisp, appreciative Indian cricket co-commentator with authentic Indian English accent',
          text: 'Harsha: |yeah| That was millimetres from the boundary rope! From the Reliance Pavilion you could see the fielder balancing like a gymnast. Game on in this IPL classic!',
        },
      ],
    },
  ],
  'ind-eng-test': [
    {
      id: 'ind-eng-welcome',
      label: 'LIVE · PINK-BALL TEST',
      ticker:
        'Golden twilight in Ahmedabad! The pink ball is swinging under lights at the Narendra Modi Stadium!',
      sfxBefore: 'crowd-roar',
      sfxAfter: 'dhol-chant',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Rich, authoritative Indian Test cricket broadcaster with authentic Indian English accent and dramatic gravitas',
          text: 'Ravi: Welcome to the twilight session of this historic Pink-Ball Test between India and England at the Narendra Modi Stadium! <breath> The sunset over Ahmedabad is painting the roof gold, and the pink ball is talking!',
        },
        {
          speaker: 'Harsha',
          style:
            'Lyrical, insightful Indian Test cricket co-commentator with authentic Indian English accent',
          text: 'Harsha: |mhm| This is the toughest hour in Test cricket, Ravi. Three slips and a gully waiting in anticipation, the crowd buzzing on every delivery, and the red-soil Motera pitch offering sharp turn!',
        },
      ],
    },
    {
      id: 'ind-eng-wicket',
      label: 'HOWZAT! · SHARP TURN',
      ticker:
        'BIG APPEAL! Spins past the outside edge and clips the top of off-stump — Motera rises as one!',
      sfxBefore: 'wicket-roar',
      sfxAfter: 'crowd-roar',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Thrilled Indian Test cricket lead voice erupting as the ball turns sharply and bowls the batter',
          text: 'Ravi: OH, WHAT A BEAUTY! <breath> Pitched on middle, gripped off the Motera clay, and clipped the top of off stump! Test cricket at its absolute finest and the whole stadium is on its feet!',
        },
        {
          speaker: 'Harsha',
          style:
            'Admiring, eloquent Indian cricket analyst with authentic Indian English accent',
          text: 'Harsha: |yeah| <gasp> That is the delivery every spinner dreams about! If you are sitting straight behind the bowler’s arm in the North Stand, you just witnessed pure bowling poetry!',
        },
      ],
    },
    {
      id: 'ind-eng-coverdrive',
      label: 'GLORIOUS COVER DRIVE · FOUR!',
      ticker:
        'CRISP OFF THE MIDDLE! Pierces the extra-cover gap and races across the lush Motera turf for four!',
      sfxBefore: 'bat-six',
      sfxAfter: 'crowd-roar',
      lines: [
        {
          speaker: 'Ravi',
          style:
            'Joyful, appreciative Indian Test broadcaster admiring a textbook cover drive',
          text: 'Ravi: CRACKING COVER DRIVE! <breath> Lean into it, hold the pose, and watch it race across this lightning-fast Motera outfield to the boundary cushion for four!',
        },
        {
          speaker: 'Harsha',
          style:
            'Warm, poetic Indian cricket commentator with authentic Indian English accent',
          text: 'Harsha: <laugh> |yeah| You could frame that shot and hang it in the pavilion! Pure timing, effortless grace, and fifty thousand cheers ringing out across Gujarat!',
        },
      ],
    },
  ],
};

export function getMatchCommentaryMoments(matchId: string): CommentaryMoment[] {
  return MATCH_COMMENTARY_MOMENTS[matchId] ?? MATCH_COMMENTARY_MOMENTS['ind-aus-t20'];
}
