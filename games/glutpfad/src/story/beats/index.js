// Beat handler registry: one handler per beat type listed in BEAT_TYPES (schema.js).
//
// A handler is a small state machine working on a beat instance `b`
//   { def, type, path, thread, handler, done, alive, sub, subTag, …handler state }
// and the runner `R` (ScriptRunner in ../script.js):
//   enter(b, R)            required – start the beat; set b.done = true when it finishes immediately
//   update(b, dt, R)       optional – called every simulation step until b.done
//   exit(b, R, aborted)    optional – clean up; aborted = chapter unload / script stop
//   skip(b, R)             optional – G.script.skip() while the beat holds the stage (dialogue / cutscene)
//   force(b, R)            optional – G.script.debugCompleteBeat(); default just sets b.done
//   replay(def, R, path)   optional – instant world-state effect during checkpoint fast-forward
//   status(b)              optional – short progress string for G.script.describe()
// A beat may set b.sub (+ b.subTag) to a beat list that runs as a sub-sequence right after it.
import { flowBeats } from './flow.js';
import { dialogueBeats } from './dialogue.js';
import { objectiveBeats } from './objectives.js';
import { encounterBeats } from './encounters.js';

export const HANDLERS = { ...flowBeats, ...dialogueBeats, ...objectiveBeats, ...encounterBeats };
