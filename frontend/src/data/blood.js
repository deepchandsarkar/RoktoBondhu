export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// Red blood cell compatibility: who can RECEIVE from whom
export const CAN_RECEIVE_FROM = {
  "A+": ["A+", "A-", "O+", "O-"],
  "A-": ["A-", "O-"],
  "B+": ["B+", "B-", "O+", "O-"],
  "B-": ["B-", "O-"],
  "AB+": ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
  "AB-": ["A-", "B-", "AB-", "O-"],
  "O+": ["O+", "O-"],
  "O-": ["O-"],
};

// ...and who each group can GIVE to
export const CAN_GIVE_TO = Object.fromEntries(
  BLOOD_GROUPS.map((g) => [g, BLOOD_GROUPS.filter((r) => CAN_RECEIVE_FROM[r].includes(g))])
);
