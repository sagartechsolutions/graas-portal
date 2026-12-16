/**
 * GRAAS Robo Lab for college students and professionals (17 Dec 2026, Sagar: "add Robo lab for students and professionals
 * (as we made for school students) with learning, keep difficulty level at their level and moderate, and will get certificate").
 * Five parts. Each one: four short notes, a working bench with three tasks, five questions. The first answer is always the
 * right one (the screen mixes them). A wrong answer shows the right one and the reason, and comes back once. Nobody fails.
 * `who`: "all" is asked at both levels, "college" or "professional" only there.
 */
export type ProPartId = "arm" | "control" | "plc" | "vision" | "cell";
export type ProLevel = "college" | "professional";
export type ProLab = { level: ProLevel | null; certificate_no: string | null; completed_at: string | null; parts: Partial<Record<ProPartId, { first_right: number; asked: number; plays: number; completed_at: string }>> };
type Who = "all" | ProLevel;
export type ProQ = [who: Who, q: string, answers: [string, string, string, string], why: string];
export type ProPart = { id: ProPartId; n: number; title: string; short: string; icon: string; color: string; notes: [string, string][]; more: Record<ProLevel, [string, string]>; tasks: Record<ProLevel, [string, string, string]>; bank: ProQ[] };
export const PRO_ASK = 5;

export const PRO_PARTS: ProPart[] = [
  {
    id: "arm", n: 1, title: "Robot arm reach", short: "Move two joints to the part, change the elbow, get past a post", icon: "robot", color: "#067a2e",
    notes: [
      ["Two angles give one point", "The base joint turns the whole arm. The elbow joint turns only the second link. From both angles you can always calculate where the gripper is. This is forward kinematics."],
      ["One point can have two answers", "Going the other way, from a point to the angles, is inverse kinematics. A two-link arm reaches most points in two ways: elbow up and elbow down."],
      ["The reach is a ring", "This arm has links of 300 mm and 250 mm. Fully stretched it reaches 550 mm. Fully folded it comes no closer than 50 mm to its base."],
    ],
    more: {
      college: ["For your project report", "x = 300 cos A + 250 cos (A + B) and y = 300 sin A + 250 sin (A + B), where A is the base angle and B the elbow angle. Watch both values change while you move the sliders."],
      professional: ["On the shop floor", "An arm that is stretched almost straight is near a singularity: a small straight move then needs a very high joint speed. Place fixtures so that the work happens with the elbow clearly bent."],
    },
    tasks: {
      college: ["Put the gripper on the part. You are there when the distance is 12 mm or less.", "Reach the same part again, with the elbow on the other side.", "Reach the new part without touching the post."],
      professional: ["Put the gripper on the part on the left side, within 6 mm.", "Reach the same part again, with the elbow on the other side.", "Reach the new part without touching the post, within 6 mm."],
    },
    bank: [
      ["all", "Two links of 300 mm and 250 mm are fully stretched. How far does the arm reach?", ["550 mm", "300 mm", "275 mm", "50 mm"], "The longest reach is the sum of the two links."],
      ["all", "The same arm folds back completely. How close can the gripper come to the base?", ["50 mm", "0 mm", "250 mm", "125 mm"], "The closest point is the difference of the links: 300 minus 250."],
      ["all", "In how many ways can a two-link arm reach one point well inside its ring?", ["Two, elbow up and elbow down", "One", "Three", "None"], "The elbow can be on either side of the line from the base to the point."],
      ["college", "The base angle is 90° and the elbow angle is 0°. Where is the gripper of this arm?", ["550 mm straight above the base", "550 mm to the right of the base", "300 mm above and 250 mm to the right", "50 mm above the base"], "With the elbow straight, both links point up, so their lengths add."],
      ["college", "You know where the part is and you need the joint angles. This calculation is called:", ["Inverse kinematics", "Forward kinematics", "Load balancing", "Homing"], "Forward goes from angles to position. Inverse goes from position to angles."],
      ["college", "The arm is fully stretched. Which 1° move shifts the gripper more?", ["1° at the base joint", "1° at the elbow joint", "Both shift it equally", "Neither shifts it"], "The base joint swings the full 550 mm, the elbow only the 250 mm link."],
      ["professional", "The arm works almost fully stretched and must move in a straight line. What do you see near that pose?", ["Very high joint speed for a small tool move", "Lower motor current", "Better accuracy in every direction", "Two more free axes"], "Near a singularity one direction of motion is lost, so joint speeds rise steeply."],
      ["professional", "The base joint is wrong by 0.1° at a reach of 550 mm. The error at the tool is about:", ["1 mm", "0.1 mm", "5 mm", "10 mm"], "0.1° is 0.00175 radian, and 0.00175 × 550 mm is about 1 mm."],
      ["professional", "A fixture blocks the path with the elbow low. What do you try first?", ["The other elbow configuration, or a via point", "A longer robot", "A higher speed", "Removing the guard"], "Changing the configuration or adding a via point costs nothing and often clears the fixture."],
    ],
  },
  {
    id: "control", n: 2, title: "Motor control", short: "Tune a PID loop until the joint stops exactly on target", icon: "factory", color: "#1f63d6",
    notes: [
      ["The loop acts on the error", "The controller compares the target with the measured angle. The difference is the error. It turns this error into motor effort, many times each second."],
      ["P pushes, D brakes", "P gives effort in proportion to the error: more P is faster, but the joint swings past the target. D works against speed, like a brake, and calms the swing."],
      ["I removes what is left", "A constant load, such as the weight of a part, can hold the joint a little short of the target. I adds up this small error over time until it is gone. Too much I brings the swing back."],
    ],
    more: {
      college: ["Read the curve", "Overshoot is how far the first peak goes past the target, in percent. Settling time is when the curve enters a 2% band around the target and stays there. The bench shows both."],
      professional: ["What drives do in practice", "A servo drive runs three loops: current inside, then speed, then position. Tune from the inside out. When the motor is at its limit, freeze the I part, or it winds up and overshoots. This bench does that for you."],
    },
    tasks: {
      college: ["Use only P. Reach 90% of the target within 0.4 s, and look at the swing.", "Add D. Keep the overshoot under 10% and settle within 1.5 s.", "A load now pulls the joint down. End within 0.5° of the target, overshoot under 15%, settled within 2.5 s."],
      professional: ["Use only P. Reach 90% of the target within 0.3 s, and look at the swing.", "Add D. Keep the overshoot under 3% and settle within 0.9 s.", "A load now pulls the joint down. End within 0.3° of the target, overshoot under 8%, settled within 1.6 s."],
    },
    bank: [
      ["all", "The joint swings past the target and comes back several times. What do you add first?", ["More D", "More P", "More I", "A higher target"], "D works against speed, so it brakes the joint before the target."],
      ["all", "A constant load leaves the joint 3° short of the target. Which part of PID removes this?", ["I", "P", "D", "None of them"], "I adds up the remaining error over time and raises the effort until the error is zero."],
      ["all", "The target is 90° and the first peak reaches 99°. How large is the overshoot?", ["10%", "9%", "1%", "19%"], "9° past a 90° step is 9 ÷ 90, which is 10%."],
      ["college", "What does the controller in a closed loop act on?", ["The target minus the measured value", "Only the target", "Only the motor temperature", "The supply voltage"], "That difference is the error. Without a measurement there is no closed loop."],
      ["college", "You raise only P more and more. What happens?", ["The joint gets faster, but swings more", "The joint gets slower and calmer", "Nothing changes", "The load becomes lighter"], "More P means more effort for the same error, so the joint arrives with more speed."],
      ["college", "When is the joint called settled?", ["When it stays inside a small band around the target", "When it touches the target for the first time", "When it starts to move", "When it reaches the highest point"], "A curve can cross the target several times. Settled means that it stays."],
      ["professional", "During a long move the motor is at its limit, and afterwards the axis overshoots badly. The usual cause is:", ["Integral windup", "Backlash in the gear", "A loose encoder cable", "Too little P"], "The I part kept adding up while the motor could not do more. Anti-windup stops this."],
      ["professional", "After you raise D, the motor buzzes. What helps?", ["Filtering the measured signal used for D", "Raising D further", "Removing P", "A much slower control cycle"], "D reacts to fast changes, so it also amplifies measurement noise."],
      ["professional", "Which loop of a servo drive has to be the fastest?", ["The current (torque) loop", "The position loop", "The speed loop", "All run at the same speed"], "An outer loop works well only when the loop inside it reacts much faster."],
    ],
  },
  {
    id: "plc", n: 3, title: "PLC logic", short: "Build a ladder rung and let the test run it", icon: "learn", color: "#8a4b00",
    notes: [
      ["The scan", "A PLC reads all inputs, works through the program from top to bottom, writes the outputs, and starts again. One round takes a few milliseconds."],
      ["Two kinds of contact", "A normally open contact (NO) passes when its signal is 1. A normally closed contact (NC) passes when its signal is 0. Contacts in a row mean AND. Contacts side by side mean OR."],
      ["Holding itself in", "Start is only a push. To keep the motor running, place a contact of the motor beside Start. The motor then holds itself in until something in the row opens."],
    ],
    more: {
      college: ["Stop has to win", "If someone presses Start and Stop together, the motor must stay off. This works when Stop is in the same row as everything else, not beside it."],
      professional: ["Field wiring changes the contact", "A Stop button is wired normally closed, so its input is 1 while all is well, and a broken wire also stops the machine. In the program you therefore use a normally open contact for it."],
    },
    tasks: {
      college: ["The motor runs only while Start is pressed, and never while Stop is pressed.", "The motor keeps running after Start is released, until Stop is pressed.", "Same as before, and the motor also stops whenever the guard door opens."],
      professional: ["Stop is wired normally closed, so its input is 1 when not pressed. Build start, hold and stop.", "Add the guard door: its input is 1 only while the door is closed.", "This rung is for forward. It must never run while reverse is on, and it must not start again by itself when reverse goes off."],
    },
    bank: [
      ["all", "What keeps the motor running after you release Start?", ["A contact of the motor itself, beside Start", "A second Start button in the same row", "A faster scan", "The Stop button"], "This is the holding contact. It passes as long as the motor output is on."],
      ["all", "Reading inputs, running the program and writing outputs, again and again, is called:", ["The scan cycle", "The watchdog", "The interrupt", "The handshake"], "Its length decides how quickly the PLC can react."],
      ["all", "Two contacts in a row, one after the other, work like:", ["AND", "OR", "NOT", "XOR"], "Power reaches the coil only when both contacts pass."],
      ["college", "Two contacts side by side, in parallel, work like:", ["OR", "AND", "NOT", "NAND"], "One passing branch is enough."],
      ["college", "A normally closed contact in the ladder passes when its signal is:", ["0", "1", "Changing", "Either 0 or 1"], "It is the opposite of a normally open contact."],
      ["college", "Start and Stop are pressed at the same time. In a correct start-stop rung the motor:", ["Stays off", "Runs", "Runs slowly", "Switches on and off"], "Stop sits in the row, so it opens the path whatever Start does."],
      ["professional", "Why is a Stop button wired normally closed in the field?", ["A broken wire then also stops the machine", "It needs less cable", "It makes the scan faster", "It lets Start win"], "A lost signal has the same effect as pressing Stop. This is fail-safe wiring."],
      ["professional", "The Stop input is 1 while the button is not pressed. Which contact do you place in the rung?", ["Normally open", "Normally closed", "None, it stops by itself", "A timer contact"], "The row must pass while the input is 1, so it is a normally open contact."],
      ["professional", "Forward and reverse contactors must never close together. What do you need?", ["An interlock in the program and in the wiring", "Only an interlock in the program", "Only a warning lamp", "Two Start buttons"], "A welded contactor is not visible to the program, so the wiring has to block it too."],
    ],
  },
  {
    id: "vision", n: 4, title: "Machine vision", short: "Help a camera count parts and reject the bad ones", icon: "globe", color: "#6b3fd4",
    notes: [
      ["From grey to black and white", "Each pixel has a brightness from 0 to 255. A threshold splits them: brighter than the limit counts as part, darker as background. Too low and the belt counts as part, too high and parts break up."],
      ["Ignore what is too small", "Dust and scratches are also bright. Connected bright pixels form a spot, and a minimum area drops every spot that is too small to be a part."],
      ["Every limit has a price", "Measurements scatter. A narrow limit throws away good parts (false reject). A wide limit lets bad parts through (false accept)."],
    ],
    more: {
      college: ["Light comes first", "Good light solves more than a better camera. A backlight shows the outline, a light from the side shows scratches and letters."],
      professional: ["Check the gauge before the limit", "If the measuring system itself scatters, no limit works well. Check repeatability first, and place the limits a little inside the tolerance when a bad part would reach the customer."],
    },
    tasks: {
      college: ["Set the threshold so that the camera finds exactly the 8 parts on the belt.", "Dust has fallen on the belt. Find exactly the 8 parts again.", "Set the two limits so that no bad part passes and at most 2 good parts are rejected."],
      professional: ["The light is uneven. Set the threshold so that the camera finds exactly the 8 parts.", "Dust has fallen on the belt. Find exactly the 8 parts again.", "Set the two limits so that no bad part passes and at most 1 good part is rejected."],
    },
    bank: [
      ["all", "The lamp gets weaker during the shift and a fixed threshold starts to miss parts. What do you do first?", ["Keep the light constant, with a stable lamp and shielding", "Buy a camera with more pixels", "Run the belt faster", "Print larger labels"], "The threshold was right for the old light. Constant light keeps it right."],
      ["all", "Small dust spots are counted as parts. Which setting helps?", ["A minimum area", "A lower threshold", "A wider lens", "A longer cable"], "Dust forms small spots. A minimum area drops them and keeps the parts."],
      ["all", "The system rejects a part that is good. This is called:", ["A false reject", "A false accept", "A true reject", "A missed part"], "It costs scrap. A false accept is worse: a bad part goes out."],
      ["college", "What does a threshold do to a grey picture?", ["Turns it into two levels, part and background", "Makes it sharper", "Adds colour", "Makes it larger"], "Each pixel is only compared with one limit."],
      ["college", "The camera sees 200 mm with 1,000 pixels. How wide is one pixel on the part?", ["0.2 mm", "5 mm", "2 mm", "0.02 mm"], "200 mm ÷ 1,000 pixels is 0.2 mm."],
      ["college", "Which light shows the outline of a part best?", ["A backlight behind the part", "A small lamp from the front", "Daylight from a window", "No light"], "The part becomes a dark shape on a bright field with clear edges."],
      ["professional", "The tolerance band is 0.20 mm wide. By the common ten-to-one rule, the gauge should resolve about:", ["0.02 mm", "0.2 mm", "0.002 mm", "1 mm"], "One tenth of the band leaves room for the scatter of the gauge itself."],
      ["professional", "A bad part at the customer costs far more than one scrapped good part. Where do you set the limits?", ["A little inside the tolerance", "Exactly on the tolerance", "A little outside the tolerance", "At the average of all parts"], "Doubtful parts are then rejected. This margin is called a guard band."],
      ["professional", "Parts move at 500 mm/s and the exposure time is 2 ms. How large is the blur?", ["1 mm", "0.1 mm", "4 mm", "10 mm"], "500 mm/s × 0.002 s is 1 mm. Flash light or a shorter exposure reduces it."],
    ],
  },
  {
    id: "cell", n: 5, title: "Robot cell", short: "Meet the takt time and place the light curtain", icon: "people", color: "#b4231a",
    notes: [
      ["Takt time", "Working time divided by the parts needed. If a shift has 27,000 seconds and needs 480 parts, one part has to leave every 56 seconds. The cell has to be at least as fast."],
      ["The slowest step decides", "Robot and process work side by side. The slower of the two sets the cycle time, so improving the other one gives nothing. A second fixture halves the process time per part."],
      ["Distance is time", "A person walks while the robot is still stopping. The light curtain must stand far enough away. Simplified: distance = 1,600 mm/s × stopping time + 128 mm for this curtain."],
    ],
    more: {
      college: ["Speed has two sides", "A faster robot helps the cycle time but needs longer to stop, so the curtain moves away and the cell grows. A double gripper saves time without more speed."],
      professional: ["Plan with real availability", "No cell runs 100% of the shift. Divide the demand by the availability, or multiply the takt time with it. For a real cell use the full safety standard (ISO 13855) and a risk assessment. This bench uses a simplified formula."],
    },
    tasks: {
      college: ["The takt time is 56 s. Bring the cycle time to 56 s or less.", "Place the light curtain: far enough for this robot speed, and no more than 1,000 mm away.", "The hall has only 650 mm for the curtain. Now you may add a double gripper. Keep 56 s and the safe distance."],
      professional: ["The demand gives 48 s, and the cell runs 90% of the time. Bring the cycle time to 43 s or less.", "Place the light curtain: far enough for this robot speed, and no more than 900 mm away.", "The hall has only 750 mm for the curtain. Now you may add a double gripper. Keep 43 s and the safe distance."],
    },
    bank: [
      ["all", "A shift has 27,000 working seconds and needs 450 parts. What is the takt time?", ["60 s", "45 s", "75 s", "17 s"], "27,000 ÷ 450 is 60 seconds for each part."],
      ["all", "The robot needs 30 s per part, welding 50 s and inspection 20 s, all side by side. What is the cycle time?", ["50 s", "30 s", "100 s", "20 s"], "The slowest step decides, so welding is the bottleneck."],
      ["all", "The robot needs longer to stop than before. The light curtain has to be:", ["Farther away", "Closer", "Higher", "Switched off"], "A person covers more distance while the robot is still moving."],
      ["college", "The cycle time is longer than the takt time. What is the result?", ["The demand is not met", "Too many parts are made", "The robot overheats", "Nothing changes"], "Parts leave more slowly than they are needed."],
      ["college", "Why does a double gripper save time?", ["It takes out the finished part and puts in the new one in one visit", "It doubles the robot speed", "It doubles the payload", "It removes the process time"], "One trip to the fixture is saved for every part."],
      ["college", "What must have stopped before a person can reach into the cell?", ["Every dangerous movement", "Only the conveyor", "Only the lamp", "The air conditioning"], "That is why the safety distance uses the full stopping time of the cell."],
      ["professional", "A cell has 90% availability, 95% performance and 98% quality. Its OEE is about:", ["84%", "94%", "90%", "78%"], "0.90 × 0.95 × 0.98 is about 0.84."],
      ["professional", "Welding is the bottleneck. What does a faster robot bring?", ["No more output", "Twice the output", "A shorter takt time", "Less scrap in welding"], "Output follows the bottleneck. First shorten welding or add a fixture."],
      ["professional", "With distance = 1,600 × T + 128 mm and a stopping time of 0.4 s, the curtain needs at least:", ["768 mm", "640 mm", "512 mm", "1,728 mm"], "1,600 × 0.4 is 640, plus 128 is 768 mm."],
    ],
  },
];

export const proDone = (l?: ProLab | null) => Object.keys(l?.parts ?? {}).length;
/** The questions for one level, by their place in the bank. */
export const proBank = (p: ProPart, level: ProLevel) => p.bank.map((q, k) => ({ q, k })).filter(({ q }) => q[0] === "all" || q[0] === level).map(({ k }) => k);
export const LEVEL_NAME: Record<ProLevel, string> = { college: "engineering student level", professional: "professional level" };
