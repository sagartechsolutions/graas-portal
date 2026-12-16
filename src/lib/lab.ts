/* The GRAAS Robo Lab for school students (16 Dec 2026): the five series, their lessons, questions and facts.
   Two levels: "junior" for Class 1 to 5 and "senior" for Class 6 to 12. Every question carries the reason, because a
   wrong answer is shown the right one and why. In `a`, the first answer is the right one; the screen mixes the order. */

export type SeriesId = "build" | "sense" | "power" | "code" | "arm";
export type Q = { q: string; a: string[]; why: string };
export type Series = { id: SeriesId; n: number; title: string; tag: string; badge: string; game: string; color: string; learn: { t: string; d: string }[]; junior: Q[]; senior: Q[] };
export type RobotCfg = { head: "square" | "round" | "dome"; base: "wheels" | "tracks" | "legs" | "fly"; arms: "claw" | "hand" | "tool"; color: ColorId; name: string };
export type ColorId = "green" | "blue" | "orange" | "pink" | "purple" | "yellow";
export type Lab = { robot: RobotCfg | null; days: number; streak: number; today_done: boolean; certificate_no: string | null; completed_at: string | null; series: Partial<Record<SeriesId, { first_right: number; asked: number; plays: number; completed_at: string }>> };

export const COLORS: Record<ColorId, { main: string; soft: string; name: string }> = {
  green: { main: "#02ae3e", soft: "#dcf5e4", name: "Green" },
  blue: { main: "#2b7fff", soft: "#dfeaff", name: "Blue" },
  orange: { main: "#ff8a3d", soft: "#ffe9d9", name: "Orange" },
  pink: { main: "#f2559c", soft: "#ffe1ee", name: "Pink" },
  purple: { main: "#7d57e6", soft: "#e9e2ff", name: "Purple" },
  yellow: { main: "#f4b41a", soft: "#fff2cf", name: "Yellow" },
};
export const FIRST_ROBOT: RobotCfg = { head: "square", base: "wheels", arms: "hand", color: "green", name: "" };

export const isJunior = (studyYear?: string | null) => {
  const n = Number(String(studyYear ?? "").replace(/\D/g, ""));
  return n >= 1 && n <= 5;
};
export const doneCount = (lab?: Lab | null) => Object.keys(lab?.series ?? {}).length;

export const SERIES: Series[] = [
  {
    id: "build",
    n: 1,
    title: "Build your robot",
    tag: "Robot parts",
    badge: "Robot Builder",
    game: "Put the parts together, then design your own robot.",
    color: "#02ae3e",
    learn: [
      { t: "A robot senses, thinks and acts", d: "It takes in information, decides what to do, and then does it. A machine that only spins, like a plain fan, does not decide anything." },
      { t: "Every part has a job", d: "The battery gives power. The controller is the brain. Sensors are like eyes and ears. Motors make it move." },
      { t: "Shape follows the work", d: "Wheels are quick on flat floors, tracks grip rough ground, legs can step over things, and propellers let a drone fly." },
    ],
    junior: [
      { q: "Which part is like the robot's brain?", a: ["The controller", "The wheel", "The battery"], why: "The controller runs the program and decides what the robot does next." },
      { q: "What gives a robot its power?", a: ["The battery", "The antenna", "The paint"], why: "The battery stores electrical energy. Without it nothing can move or think." },
      { q: "Which part helps the robot move on the floor?", a: ["Wheels with motors", "The camera", "The speaker"], why: "Motors turn the wheels, and the wheels push against the floor." },
      { q: "What does a robot use to pick things up?", a: ["A gripper", "A battery", "A light"], why: "A gripper is a robot's hand. It opens and closes to hold things." },
      { q: "Which robot can fly?", a: ["A drone", "A vacuum cleaner robot", "A robot arm"], why: "A drone has propellers that push air down, and that lifts it up." },
      { q: "Robots only do what they are programmed to do. True or false?", a: ["True", "False"], why: "People write the program. Even robots that learn are following a program that tells them how to learn." },
    ],
    senior: [
      { q: "What are the three steps almost every robot repeats?", a: ["Sense, think, act", "Start, stop, charge", "Lift, drop, return"], why: "It reads its sensors, its controller decides, and its motors act. Then the loop begins again, many times a second." },
      { q: "What is an actuator?", a: ["A part that turns energy into movement", "A part that stores the program", "A part that measures light"], why: "Motors, hydraulic cylinders and solenoids are all actuators. They are the muscles of a robot." },
      { q: "Which small computer board is often used to control student robots?", a: ["Arduino", "Bluetooth", "Breadboard"], why: "An Arduino is a microcontroller board. Bluetooth is a way to send data, and a breadboard only holds the wiring." },
      { q: "Which base is best for a robot on loose sand and rubble?", a: ["Tracks", "Small hard wheels", "A single caster wheel"], why: "Tracks spread the weight over a large area, so the robot does not sink and keeps its grip." },
      { q: "The word robot comes from the Czech word robota. What does robota mean?", a: ["Forced work", "Metal man", "Clever machine"], why: "The writer Karel Čapek used it in his 1920 play R.U.R., about artificial workers." },
      { q: "Why do robots often use a gearbox with a motor?", a: ["To get more turning force at a lower speed", "To make the motor colder", "To store electricity"], why: "Gears trade speed for torque. That is how a small, fast motor can move a heavy robot." },
    ],
  },
  {
    id: "sense",
    n: 2,
    title: "Give it senses",
    tag: "Sensors",
    badge: "Sensor Scout",
    game: "Park a robot without bumping the wall, then pick the right sensor for each job.",
    color: "#2b7fff",
    learn: [
      { t: "Sensors are a robot's senses", d: "A light sensor sees bright and dark, a microphone hears, and a temperature sensor feels heat." },
      { t: "Sound can measure distance", d: "An ultrasonic sensor sends a sound too high for us to hear and times the echo. Bats find their way in the same way." },
      { t: "A robot needs time to stop", d: "If it brakes too late, it hits the wall. Engineers test many times to find the right distance." },
    ],
    junior: [
      { q: "Which sensor helps a robot know that it is dark?", a: ["Light sensor", "Sound sensor", "Touch sensor"], why: "A light sensor measures how bright it is. Street lights use one to switch on at night." },
      { q: "Which animal finds its way using echoes, like an ultrasonic sensor?", a: ["Bat", "Cow", "Hen"], why: "Bats make very high sounds and listen for the echo to find walls and insects." },
      { q: "A robot must stop when someone claps. Which sensor does it need?", a: ["Sound sensor", "Colour sensor", "Line sensor"], why: "A sound sensor is a small microphone. It notices the clap." },
      { q: "Which sensor is like the skin on your finger?", a: ["Touch sensor", "Light sensor", "Sound sensor"], why: "A touch sensor tells the robot that something has pressed against it." },
      { q: "A robot follows a black line on a white floor. What is it looking for?", a: ["The difference between black and white", "The smell of the line", "The sound of the line"], why: "Black reflects very little light and white reflects a lot. The sensor notices the difference." },
      { q: "Why do robots need sensors?", a: ["To know what is around them", "To look pretty", "To become heavier"], why: "Without sensors a robot cannot tell if a wall, a person or a step is in front of it." },
    ],
    senior: [
      { q: "An ultrasonic sensor measures distance by timing what?", a: ["The echo of a sound pulse", "The colour of the object", "The weight of the object"], why: "Distance = speed of sound × time ÷ 2. We divide by 2 because the sound goes there and comes back." },
      { q: "How does an infrared line sensor find a black line on a white floor?", a: ["Black reflects less infrared light than white", "Black is colder than white", "Black makes an echo"], why: "The sensor shines infrared light down and measures how much returns. Over black, very little returns." },
      { q: "Which sensor tells a drone how much it is tilting?", a: ["Gyroscope and accelerometer", "Microphone", "Moisture sensor"], why: "Together they are called an IMU. Your phone uses the same sensors to turn its screen." },
      { q: "In farming, which sensor helps to save water?", a: ["Soil moisture sensor", "Line sensor", "Sound sensor"], why: "The system waters the field only when the soil is dry, so no water is wasted." },
      { q: "What does LiDAR use to build a map of the surroundings?", a: ["Laser light", "Loud sound", "Magnets"], why: "LiDAR times laser pulses that bounce back. Many self-driving vehicles and survey drones use it." },
      { q: "Why do engineers often use two different sensors for the same job?", a: ["If one is wrong, the other can catch it", "To make the robot heavier", "Because one sensor cannot be switched on alone"], why: "This is called redundancy. It is very important in cars, aircraft and medical machines." },
    ],
  },
  {
    id: "power",
    n: 3,
    title: "Power it up",
    tag: "Circuits",
    badge: "Circuit Star",
    game: "Turn the wires to make a closed circuit and start the motor.",
    color: "#f4b41a",
    learn: [
      { t: "Electricity needs a complete path", d: "It leaves one end of the battery, passes through the motor, and returns to the other end. A gap anywhere stops everything." },
      { t: "A switch is a gap you control", d: "Off means the path is broken. On means the path is complete." },
      { t: "Stay safe", d: "Robots like this use small batteries. Never touch or open a wall socket: that electricity can kill." },
    ],
    junior: [
      { q: "What must a circuit be, so that the motor runs?", a: ["A complete loop", "A straight line with a gap", "Very long"], why: "Electricity has to travel all the way round and back to the battery." },
      { q: "What does a switch do?", a: ["Opens and closes the path", "Makes new electricity", "Changes the colour of the wire"], why: "When the switch is off there is a gap, and nothing flows." },
      { q: "Which of these lets electricity pass easily?", a: ["Copper wire", "Rubber", "Wood"], why: "Copper is a conductor. Rubber and wood are insulators, so they stop it." },
      { q: "Why are wires covered with plastic?", a: ["To keep us safe", "To make them heavier", "To make them smell nice"], why: "Plastic does not let electricity through, so it protects us." },
      { q: "May you put anything inside a wall socket?", a: ["No, never", "Yes, if it is small", "Yes, if it is metal"], why: "Wall electricity is very strong and can kill. Always ask an adult." },
      { q: "Which part turns electricity into movement?", a: ["Motor", "Battery", "Bulb"], why: "A motor spins when electricity flows through it." },
    ],
    senior: [
      { q: "What is the unit of electric current?", a: ["Ampere", "Volt", "Ohm"], why: "Current is measured in amperes, voltage in volts and resistance in ohms." },
      { q: "A 9 V battery is joined to a 450 Ω resistor. What is the current?", a: ["0.02 A (20 mA)", "50 A", "4050 A"], why: "Ohm's law: I = V ÷ R = 9 ÷ 450 = 0.02 A, which is 20 milliamperes." },
      { q: "Why is a resistor put in series with an LED?", a: ["To limit the current", "To make the battery last for ever", "To change the LED's colour"], why: "An LED has very little resistance of its own. Too much current would burn it out." },
      { q: "Two bulbs are connected in parallel and one fails. What happens to the other?", a: ["It keeps glowing", "It also goes off", "It explodes"], why: "Each bulb has its own path in a parallel circuit. House wiring is parallel for this reason." },
      { q: "What is a short circuit?", a: ["A path with almost no resistance that lets too much current flow", "A circuit made with short wires", "A circuit with a small battery"], why: "The huge current makes wires very hot and can start a fire. Fuses and MCBs cut it off." },
      { q: "If you swap the two wires of a small DC motor, what happens?", a: ["It spins the other way", "It stops for ever", "It spins twice as fast"], why: "Reversing the current reverses the magnetic force. Robots use a driver circuit called an H-bridge to do this." },
    ],
  },
  {
    id: "code",
    n: 4,
    title: "Code the robot",
    tag: "Programming",
    badge: "Code Captain",
    game: "Give your robot the steps to reach the flag. Fix the bugs.",
    color: "#7d57e6",
    learn: [
      { t: "A program is a list of steps", d: "A robot does exactly what the steps say, in order. It does not guess what you meant." },
      { t: "Bugs are normal", d: "A mistake in a program is called a bug. Finding and fixing it is called debugging, and every engineer does it every day." },
      { t: "Loops save work", d: "Instead of writing the same steps again and again, you can tell the robot to repeat them." },
    ],
    junior: [
      { q: "What do we call the list of steps we give to a robot?", a: ["A program", "A poem", "A map"], why: "A program tells the robot what to do, one step at a time." },
      { q: "What is a mistake in a program called?", a: ["A bug", "A bee", "A bolt"], why: "Programmers look for bugs and fix them. That is called debugging." },
      { q: "You want the robot to clap 10 times. What is the easy way?", a: ["Tell it to repeat the clap 10 times", "Buy ten robots", "Write nothing"], why: "Repeating steps is called a loop." },
      { q: "The robot turned left but should have turned right. What do you do?", a: ["Change that step and try again", "Throw the robot away", "Stop learning"], why: "Find the wrong step, fix it and test again. All engineers work like this." },
      { q: "Does the order of the steps matter?", a: ["Yes", "No"], why: "Put on socks and then shoes works. Shoes and then socks does not! Order matters in programs too." },
      { q: "If it is raining, take an umbrella. What kind of step is this?", a: ["A choice (if, then)", "A loop", "A bug"], why: "The robot checks something first and then decides. It is called a condition." },
    ],
    senior: [
      { q: "What is an algorithm?", a: ["A clear set of steps that solves a problem", "A type of robot", "A computer virus"], why: "A recipe is an algorithm for cooking. A program is an algorithm written so that a computer can follow it." },
      { q: "Which of these repeats a block of steps?", a: ["Loop", "Variable", "Comment"], why: "Loops such as for and while repeat steps. A variable stores a value, and a comment is a note for people." },
      { q: "distance = 8. The program says: IF distance < 10 THEN stop ELSE go. What does the robot do?", a: ["It stops", "It goes", "Nothing at all"], why: "8 is less than 10, so the condition is true and the robot stops." },
      { q: "What does a variable do in a program?", a: ["Stores a value that can change", "Makes the program run faster", "Deletes errors"], why: "For example, speed = 5 stores the number 5. The program can read it and change it later." },
      { q: "A loop has no way to end. What do we call it?", a: ["An infinite loop", "A short loop", "A function"], why: "Sometimes it is a bug. In robots it is often done on purpose: sense, think and act for ever." },
      { q: "Which language is popular both in schools and in artificial intelligence?", a: ["Python", "Morse", "Braille"], why: "Python is easy to read and has many ready-made tools for AI and robotics." },
    ],
  },
  {
    id: "arm",
    n: 5,
    title: "Work like a factory robot",
    tag: "Robot arms and automation",
    badge: "Arm Operator",
    game: "Move a robot arm, pick up the boxes and load the pallet.",
    color: "#ff8a3d",
    learn: [
      { t: "Joints give freedom", d: "Each joint lets the arm move in one more way. Engineers call this a degree of freedom. Most factory arms have six." },
      { t: "Robots do the dull, dirty and dangerous work", d: "They weld cars, paint, lift heavy loads and pack medicines, again and again, very exactly." },
      { t: "People stay in charge", d: "People design, program, repair and check robots. Safety comes first: fences, sensors and a red stop button." },
    ],
    junior: [
      { q: "What is the robot's hand at the end of its arm called?", a: ["A gripper", "A wheel", "An antenna"], why: "The gripper opens and closes to hold things, like your fingers." },
      { q: "What can you use a robot arm for in a factory?", a: ["Lifting heavy boxes", "Eating lunch", "Sleeping"], why: "Robot arms can lift heavy things all day without getting tired or hurt." },
      { q: "Your own arm bends in the middle. What is that joint called?", a: ["Elbow", "Ankle", "Neck"], why: "Robot arms have a shoulder, an elbow and a wrist, just like you." },
      { q: "A robot is moving fast in its working area. What should you do?", a: ["Stay outside the safety line", "Go close and touch it", "Stand behind it"], why: "The robot may not know that you are there. Safety comes first." },
      { q: "What does the big red button on a machine do?", a: ["Stops it at once", "Makes it faster", "Plays music"], why: "It is the emergency stop. Anyone can press it if there is danger." },
      { q: "Who tells a factory robot what to do?", a: ["People who program it", "The robot itself", "The boxes"], why: "Engineers and operators plan and program its work." },
    ],
    senior: [
      { q: "How many degrees of freedom does a typical industrial robot arm have?", a: ["6", "1", "20"], why: "Three to reach any point in its working space and three more to turn the tool to any angle." },
      { q: "What is a cobot?", a: ["A robot designed to work safely beside people", "A robot made only of copper", "A broken robot"], why: "Cobot is short for collaborative robot. It senses contact and stops or slows down." },
      { q: "What is automation?", a: ["Using machines and control systems to do work with little human effort", "Driving a car by hand", "Painting by hand"], why: "From a washing machine to a whole car plant, automation follows a set process by itself." },
      { q: "What is a PLC used for?", a: ["Controlling machines in a factory", "Printing letters", "Playing music"], why: "A Programmable Logic Controller reads sensors and switches and controls motors and valves, all day, every day." },
      { q: "What is it called when a computer works out the joint angles needed to reach a point?", a: ["Inverse kinematics", "Photosynthesis", "Evaporation"], why: "In this game, when you drag the gripper, the arm solves inverse kinematics to follow your finger." },
      { q: "What was Unimate, which started work in 1961?", a: ["The first industrial robot used in a factory", "The first computer mouse", "The first drone"], why: "It worked at a General Motors plant in the United States, lifting hot metal parts." },
    ],
  },
];

export const FACTS = [
  "Chandrayaan-3 landed near the Moon's south pole on 23 August 2023. Its rover, Pragyan, is a six-wheeled robot built in India.",
  "An octopus has no bones. Engineers copy it to build soft robots that can squeeze through small gaps.",
  "Surgeons can use robot arms that remove the tiny shake of a human hand.",
  "Drones can check a whole field in minutes and show a farmer which plants need help.",
  "NASA's rover Curiosity has been driving on Mars since August 2012.",
  "Robots clean solar panels in deserts without using any water.",
  "The word robotics was first used by the writer Isaac Asimov, in a story from the early 1940s.",
  "Some robots dive deep under the sea, where the pressure would crush a person.",
  "Robot guide dogs are being tested to help blind people walk safely.",
  "Warehouse robots bring the whole shelf to the person, so nobody has to walk far.",
];

/** The same question for the whole day, a different one tomorrow. */
export function questionOfDay(today: string, junior: boolean) {
  const all = SERIES.flatMap((s) => (junior ? s.junior : s.senior));
  const day = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  return { q: all[(day * 7) % all.length], fact: FACTS[day % FACTS.length] };
}

export function mix<T>(list: T[]): T[] {
  const x = [...list];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}
