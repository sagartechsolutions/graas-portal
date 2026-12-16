/**
 * The GRAAS Skill Series for college students: five short parts at engineering level. Each has notes to read and a bank
 * of questions; six are asked at a time. The first answer is always the right one (they are mixed on screen).
 * A wrong answer shows the right one and the reason, and comes back once more. Nobody fails.
 */
export type SkillId = "robots" | "sensing" | "plc" | "drives" | "software";
export type SkillQ = [question: string, answers: [string, string, string, string], why: string];
export type SkillPart = { id: SkillId; n: number; title: string; short: string; icon: string; color: string; notes: [head: string, text: string][]; bank: SkillQ[] };
export type Skill = { certificate_no: string | null; completed_at: string | null; series: Partial<Record<SkillId, { first_right: number; asked: number; plays: number; completed_at: string }>> };
export const SKILL_ASK = 6;

export const SKILL_PARTS: SkillPart[] = [
  {
    id: "robots", n: 1, title: "Robots and motion", short: "Axes, reach, payload and how an arm knows where it is", icon: "robot", color: "#067a2e",
    notes: [
      ["Degrees of freedom", "Each independent way a robot can move is one degree of freedom. An arm needs six to place a tool at any position and any angle inside its reach: three for position, three for orientation."],
      ["Forward and inverse kinematics", "Forward kinematics takes the joint angles and gives the tool position, always one answer. Inverse kinematics takes a tool position and finds joint angles, which can have several answers or none."],
      ["Choosing a robot", "Look at payload (including the gripper), reach, repeatability and cycle time. SCARA suits fast flat assembly, delta suits light picking, six-axis arms suit welding and handling at angles."],
      ["Accuracy and repeatability", "Repeatability is how closely a robot returns to the same taught point. Accuracy is how closely it reaches a commanded coordinate. Most robots repeat far better than they are accurate."],
    ],
    bank: [
      ["How many degrees of freedom does an arm need to reach any position and any orientation in its workspace?", ["Six", "Three", "Four", "Two"], "Three set the position and three set the orientation of the tool."],
      ["You know all joint angles and want the tool position. What do you compute?", ["Forward kinematics", "Inverse kinematics", "Jacobian inverse", "Path planning"], "Forward kinematics goes from joint values to tool pose and gives exactly one answer."],
      ["Why can inverse kinematics give more than one answer?", ["Different joint angles, such as elbow up or elbow down, can reach the same pose", "Sensors have noise", "Motors have backlash", "The payload changes"], "A two-link arm already reaches most points with the elbow on either side."],
      ["A robot with a payload rating of 10 kg carries a 3 kg gripper. What is the heaviest part it should lift?", ["7 kg", "10 kg", "13 kg", "3 kg"], "The payload rating includes everything mounted on the flange, so the gripper counts."],
      ["Which robot type is best known for very fast pick and place of light items?", ["Delta (parallel) robot", "Six-axis welding robot", "Gantry robot", "Cylindrical robot"], "Its motors sit on the fixed base, so the moving arms are light and quick."],
      ["A robot returns to a taught point within 0.02 mm every time, but the point is 1 mm away from the coordinate it was given. The robot has:", ["Good repeatability, poor accuracy", "Good accuracy, poor repeatability", "Poor accuracy and poor repeatability", "Good accuracy and good repeatability"], "Returning to the same place is repeatability. Reaching the commanded coordinate is accuracy."],
      ["What happens near a singularity?", ["A small tool movement may need very high joint speed", "The robot loses power", "The payload doubles", "The gripper opens"], "Two axes line up, one direction of motion is lost, and joint speeds can shoot up."],
      ["SCARA robots are stiff in the vertical direction and compliant in the horizontal plane. Which job suits them best?", ["Inserting parts straight down on a flat assembly line", "Welding a car body from all sides", "Painting a curved hull", "Walking on stairs"], "That mix lets the part find its hole sideways while the robot pushes firmly down."],
      ["What does TCP mean in robot programming?", ["Tool centre point", "Torque control point", "Total cycle period", "Teach control panel"], "It is the working point of the tool, and positions are taught for it."],
      ["Which joint gives straight-line motion?", ["Prismatic", "Revolute", "Spherical", "Universal"], "A prismatic joint slides. A revolute joint turns."],
      ["What makes a collaborative robot different from a traditional industrial robot?", ["It is designed to limit force or speed near people, after a risk assessment", "It needs no safety check at all", "It always has two arms", "It can only lift 1 kg"], "The whole application, tool and part included, still needs a risk assessment."],
      ["In a joint move between two taught points, what is not guaranteed?", ["A straight line of the tool", "Reaching the end point", "Coordinated joint motion", "Respecting joint limits"], "A joint move is usually quickest, but the tool follows a curve. Use a linear move for a straight path."],
    ],
  },
  {
    id: "sensing", n: 2, title: "Sensing and vision", short: "Pick the right sensor, and help a camera see", icon: "globe", color: "#1f63d6",
    notes: [
      ["Match the sensor to the target", "Inductive sensors detect metal. Capacitive sensors also detect plastic, liquid and powder. Photoelectric sensors see almost any object at longer distance. Ultrasonic sensors work with clear or shiny objects."],
      ["Measuring position", "An incremental encoder counts pulses and needs a home position after power-up. An absolute encoder gives a unique value for each position, so it knows where it is at once."],
      ["Resolution", "An analog input of 12 bits splits its range into 4,096 steps. On a 0 to 10 V input, one step is about 2.4 mV."],
      ["Good vision starts with light", "Lighting, lens and a fixed distance matter more than clever software. Backlight gives a clean outline for measuring, while low-angle light shows scratches and engraving."],
    ],
    bank: [
      ["Which sensor should detect a steel bracket 4 mm away in an oily machine?", ["Inductive proximity sensor", "Ultrasonic sensor", "Colour camera", "Microphone"], "Inductive sensors react to metal and are not bothered by oil or dust."],
      ["You must sense water level through the wall of a plastic tank. Which sensor fits?", ["Capacitive sensor", "Inductive sensor", "Limit switch", "Thermocouple"], "A capacitive sensor reacts to the change caused by the water behind a thin plastic wall."],
      ["After a power cut a machine must know its position without homing. Which encoder do you choose?", ["Absolute encoder", "Incremental encoder", "Tachogenerator", "Reed switch"], "An absolute encoder has a unique code for every position."],
      ["An incremental encoder gives 1,000 pulses per turn and is read in x4 (quadrature) mode. How many counts per turn?", ["4,000", "1,000", "2,000", "250"], "Counting both edges of both channels gives four counts for each pulse."],
      ["About how large is one step of a 12-bit input over 0 to 10 V?", ["2.4 mV", "24 mV", "0.24 V", "10 mV"], "10 V divided by 4,096 steps is about 2.44 mV."],
      ["Why is a 4 to 20 mA signal popular in plants?", ["A broken wire reads 0 mA, so the fault is noticed, and long cables do not change the value", "It needs no power supply", "It carries video", "It is faster than light"], "The live zero at 4 mA separates a real zero reading from a broken wire."],
      ["Which lighting gives the cleanest outline to measure the diameter of a ring?", ["Backlight", "Low-angle light", "Room light", "Coloured spotlight from the top"], "A light behind the part makes a dark, sharp silhouette."],
      ["A camera must read an engraved serial number on flat metal. What helps most?", ["Light from a low angle", "A stronger backlight", "A longer cable", "A faster conveyor"], "Low-angle light makes engraved edges bright and the flat surface dark."],
      ["A thermocouple measures temperature using:", ["A small voltage made by two different metals", "The colour of light", "A change in air pressure", "A vibrating wire"], "The junction of two metals gives a voltage that depends on temperature."],
      ["Which sensor finds a clear glass bottle most reliably?", ["Ultrasonic sensor", "Inductive sensor", "Standard diffuse photoelectric sensor", "Hall sensor"], "Sound reflects from glass, while ordinary light beams often pass through it."],
      ["What does a strain gauge change when it is stretched?", ["Its electrical resistance", "Its colour", "Its magnetic field", "Its mass"], "The stretched foil is longer and thinner, so the resistance rises. Load cells use this."],
      ["Why are two encoder channels placed 90 degrees apart?", ["To know the direction of rotation", "To save power", "To double the cable length", "To reduce heat"], "Which channel leads tells you the direction."],
    ],
  },
  {
    id: "plc", n: 3, title: "PLC and automation", short: "Scan cycle, ladder logic, networks and safety", icon: "grid", color: "#8a4b00",
    notes: [
      ["The scan cycle", "A PLC reads the inputs, runs the program, then writes the outputs, again and again, usually in a few milliseconds. A pulse shorter than the scan can be missed."],
      ["Fail-safe wiring", "Stop buttons and guards are wired normally closed. A cut wire then looks like a stop command, so the machine stops instead of running on."],
      ["Programming languages", "IEC 61131-3 defines the PLC languages: ladder diagram, function block diagram, structured text and sequential function chart (instruction list is the old one)."],
      ["From sensor to screen", "Sensors and drives talk to the PLC, the PLC to the HMI beside the machine, and SCADA collects data from many PLCs across the plant."],
    ],
    bank: [
      ["What is the usual order of a PLC scan?", ["Read inputs, run program, write outputs", "Write outputs, read inputs, run program", "Run program, read inputs, stop", "Read outputs, write inputs, run program"], "The program works on a snapshot of the inputs taken at the start of the scan."],
      ["Why is an emergency stop contact wired normally closed?", ["A broken wire then stops the machine", "It uses less copper", "It is easier to press", "It makes the PLC faster"], "Loss of signal means stop. That is the fail-safe choice."],
      ["A sensor pulse lasts 2 ms and the PLC scan is 10 ms. What can happen?", ["The PLC may miss the pulse", "The PLC will always see it twice", "The sensor will burn", "The output turns on by itself"], "Use a fast counter, an interrupt input or a pulse stretcher."],
      ["Which standard defines PLC programming languages such as ladder and structured text?", ["IEC 61131-3", "ISO 9001", "IEEE 802.11", "ISO 14001"], "Part 3 of IEC 61131 is about programming languages."],
      ["What does an on-delay timer (TON) do?", ["Turns its output on after the input has stayed on for the set time", "Turns its output on at once and off after the set time", "Counts parts", "Keeps the output on for ever"], "If the input drops before the time is reached, the timer starts again from zero."],
      ["In ladder logic, how do you keep a motor running after the start button is released?", ["A seal-in (latching) contact of the motor output in parallel with the start button", "A second start button in series", "A normally closed start button", "A timer in series with stop"], "The output's own contact holds the rung until stop breaks it."],
      ["What is the main job of SCADA?", ["Collect data, show it and supervise many machines across a site", "Drive a single motor", "Replace every sensor", "Design mechanical parts"], "Real-time control stays in the PLC. SCADA supervises."],
      ["An HMI is:", ["The operator's screen for a machine", "A high-power motor inverter", "A type of gearbox", "A network cable"], "HMI stands for human machine interface."],
      ["Two outputs must never be on together, such as forward and reverse. What do you add?", ["An interlock, in the program and in the wiring", "A bigger fuse only", "A longer timer only", "A second HMI"], "The program interlock can fail or be changed, so the contactors are interlocked as well."],
      ["Which of these is an industrial Ethernet protocol?", ["PROFINET", "HDMI", "Bluetooth audio", "VGA"], "PROFINET, EtherNet/IP and EtherCAT are common on machines."],
      ["Which function may an ordinary (non-safety) PLC not do alone?", ["Be the only protection for a person at a dangerous machine", "Switch a lamp", "Count parts", "Read a temperature"], "Protecting people needs safety-rated parts, such as a safety relay or a safety PLC."],
      ["What does a PID controller use?", ["The present error, its sum over time and its rate of change", "Only the set point", "Only the motor speed", "The colour of the product"], "P acts on the present error, I on its history and D on its trend."],
    ],
  },
  {
    id: "drives", n: 4, title: "Drives and electronics", short: "Motors, gearboxes, drives and pneumatics", icon: "factory", color: "#6b3fd1",
    notes: [
      ["Motors at a glance", "Stepper motors move in fixed steps without feedback and lose torque at speed. Servo motors use feedback and hold torque at speed. Induction motors with a drive are the workhorses of plants."],
      ["Gears trade speed for torque", "A 10 to 1 gearbox gives about ten times the torque at a tenth of the speed, less the losses. It also cuts the load inertia seen by the motor by the square of the ratio, a hundred times here."],
      ["Variable frequency drives", "The speed of an induction motor follows the supply frequency. A drive changes the frequency and the voltage together, so the motor keeps its torque."],
      ["Pneumatics", "Force is pressure times area. A 50 mm cylinder at 6 bar pushes with about 1,180 N. Air is clean and quick but hard to position in the middle of a stroke."],
    ],
    bank: [
      ["A motor gives 2 Nm at 3,000 rpm through an ideal 10 to 1 gearbox. What comes out?", ["20 Nm at 300 rpm", "0.2 Nm at 30,000 rpm", "20 Nm at 3,000 rpm", "2 Nm at 300 rpm"], "Torque rises and speed falls by the same ratio. The power stays the same."],
      ["A stepper motor has a 1.8 degree step. How many full steps make one turn?", ["200", "180", "360", "100"], "360 divided by 1.8 is 200."],
      ["A four-pole induction motor runs on 50 Hz. What is its synchronous speed?", ["1,500 rpm", "3,000 rpm", "1,000 rpm", "750 rpm"], "Synchronous speed is 120 times the frequency divided by the number of poles."],
      ["How does a VFD change the speed of an induction motor?", ["By changing the supply frequency, with the voltage", "By changing the number of poles", "By heating the rotor", "By adding a gearbox"], "Keeping voltage and frequency in proportion keeps the magnetic flux steady."],
      ["About how much force does a 50 mm cylinder give at 6 bar (0.6 MPa) while pushing?", ["1,180 N", "118 N", "11,800 N", "300 N"], "Area is about 1,963 square mm. Multiplied by 0.6 N per square mm, it is about 1,180 N."],
      ["Why does a servo motor need feedback?", ["So the drive can compare the real position with the wanted one and correct it", "To keep the cable short", "To make less noise only", "To avoid using a supply"], "That closed loop is what makes it a servo."],
      ["What protects a transistor that switches a relay coil?", ["A flyback diode across the coil", "A resistor in the earth wire", "A bigger heatsink only", "A second relay"], "When the coil is switched off it makes a voltage spike. The diode gives the current a path."],
      ["PWM controls the power to a DC motor by changing:", ["The share of time the supply is on", "The colour code of the wire", "The number of brushes", "The shaft length"], "At a high switching frequency the motor sees the average voltage."],
      ["Which circuit lets a DC motor run in both directions?", ["An H-bridge", "A voltage divider", "A low-pass filter", "A rectifier"], "Four switches connect the motor either way round."],
      ["What is backlash in a gearbox?", ["Free play between the teeth when the direction changes", "Heat from the motor", "Loss of supply voltage", "Oil leakage"], "It hurts positioning, so robots often use harmonic or cycloidal gears with almost none."],
      ["A 5/2 solenoid valve has:", ["Five ports and two positions", "Five positions and two ports", "Five coils and two springs", "5 bar and 2 outlets"], "It is the common valve for a double-acting cylinder."],
      ["Through a 10 to 1 reduction gearbox, the load inertia seen by the motor is divided by:", ["100", "10", "1,000", "2"], "Reflected inertia falls with the square of the gear ratio."],
    ],
  },
  {
    id: "software", n: 5, title: "Robot software", short: "ROS 2, control loops, mapping and AI", icon: "sparkle", color: "#c2261a",
    notes: [
      ["ROS 2 in one minute", "A robot program is split into nodes. Nodes share streams of data on topics, ask for a quick answer with services, and run long tasks with progress using actions."],
      ["Knowing where you are", "Wheel odometry drifts because small errors add up. Robots combine it with other sensors, such as an IMU and a lidar. SLAM builds a map and finds the robot's place on it at the same time."],
      ["Planning a path", "A global planner such as A* finds a route on the map. A local planner follows it and avoids what was not on the map, such as a person."],
      ["AI on the robot", "A model learns from examples. Keep some data aside for testing, and check results on real parts and real light, because a model can do well in the lab and fail on the line."],
    ],
    bank: [
      ["In ROS 2, which one suits a camera that sends images all the time?", ["A topic", "A service", "A parameter", "A launch file"], "Topics carry continuous streams from publishers to subscribers."],
      ["Which ROS 2 feature suits \"drive to the kitchen\" with progress and the option to cancel?", ["An action", "A topic", "A parameter", "A package"], "Actions are for long tasks. They give feedback and can be cancelled."],
      ["What does SLAM do?", ["Builds a map and finds the robot's position on it together", "Makes motors run silently", "Stores videos in the cloud", "Charges the battery"], "It stands for simultaneous localisation and mapping."],
      ["Why does wheel odometry drift?", ["Small errors, such as wheel slip, add up over distance", "Wheels get heavier", "The map is too large", "The battery is full"], "Nothing in odometry alone corrects the error, so it only grows."],
      ["Which sensors are often joined in a Kalman filter for a mobile robot?", ["Wheel encoders and an IMU", "A printer and a keyboard", "Two batteries", "A lamp and a buzzer"], "Each covers the weakness of the other, which gives a better estimate than either alone."],
      ["What does the A* algorithm find?", ["A shortest path on a graph, guided by an estimate of the distance left", "The best motor size", "The colour of an object", "The battery level"], "With an estimate that never overstates the distance, the path it finds is the shortest."],
      ["A model is 99% right on training images but 70% on new ones. What is this called?", ["Overfitting", "Underfitting", "Calibration", "Quantisation"], "It remembered the examples instead of learning the pattern."],
      ["Why keep a separate test set?", ["To measure the model on data it has never seen", "To train it faster", "To use less memory", "To make the images sharper"], "Testing on training data gives a flattering result."],
      ["In a PID loop the output swings back and forth around the target. What do you try first?", ["Reduce the proportional gain", "Increase the integral gain a lot", "Remove the sensor", "Raise the supply voltage"], "Too much gain makes the loop overshoot and oscillate."],
      ["What is integral windup?", ["The integral term keeps growing while the actuator is already at its limit", "A motor turning too fast", "A cable twisted around the arm", "Too little memory"], "It causes a big overshoot. Limiting or pausing the integral fixes it."],
      ["Why test a robot program in simulation first?", ["Mistakes cost nothing and nobody gets hurt", "Simulation is always exactly like reality", "Real robots do not need programs", "It removes the need for real tests"], "Real friction, light and delays differ, so a careful real test still follows."],
      ["What does a digital twin add to a simulation?", ["Live data from the real machine", "A second robot arm", "Printed drawings", "A longer cable"], "The twin follows the real machine, so you can compare and predict."],
    ],
  },
];
