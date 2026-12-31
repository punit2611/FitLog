const library = [
  ["Chicken breast · cooked", 165, 31, 0, 3.6],
  ["Chicken breast · raw", 120, 22.5, 0, 2.6],
  ["Egg · boiled", 155, 12.6, 1.1, 10.6],
  ["White rice · cooked", 130, 2.7, 28, 0.3],
  ["White rice · raw", 365, 7.1, 80, 0.7],
  ["Onion · raw", 40, 1.1, 9.3, 0.1],
  ["Cucumber", 15, 0.7, 3.6, 0.1],
  ["Carrot · raw", 41, 0.9, 9.6, 0.2],
  ["Cooking oil", 884, 0, 0, 100],
  ["Baidyanath isabgol (estimate)", 200, 2, 80, 0.5],
  ["Nutrabay pea protein", 389, 77.9, 7, 5.7],
  ["Creatine powder", 51.6, 0, 12, 0.4],
];
const defaults = {
  calories: 2000,
  protein: 120,
  meals: "Breakfast, Lunch, Snack, Dinner",
  fiber: 5,
  pea: 33,
  creatine: 4,
  Push: "Incline dumbbell press, Machine fly, Lateral raise, Dumbbell shoulder press, Triceps pushdown, Overhead triceps extension",
  Pull: "Lat pulldown, Chest-supported row, Cable row, Reverse pec deck, Incline curl, Hammer curl",
  Legs: "Squat or leg press, Romanian deadlift, Leg extension, Leg curl, Hip thrust, Calf raise",
};
library.push(
  ["Egg · raw white", 52, 10.9, 0.7, 0.2],
  ["Curd · whole milk", 61, 3.5, 4.7, 3.3],
);
const foodKeys = ["category", "food", "variation"],
  liftKeys = ["split", "muscle", "exercise", "equipment", "variation"];
const defaultFoods = library.map(([name, ...macros], i) => {
  const [food, variation = "Standard"] = name.split(" · ");
  return [
    [
      "Protein",
      "Protein",
      "Protein",
      "Grains",
      "Grains",
      "Vegetables",
      "Vegetables",
      "Vegetables",
      "Fats",
      "Supplements",
      "Supplements",
      "Supplements",
      "Protein",
      "Dairy",
    ][i],
    food,
    variation,
    ...macros,
    [0, 0, 50, 0, 0, 0, 0, 0, 0, "fiber", "pea", "creatine", 0, 0][i],
  ];
});
const defaultLifts = [];
function lift(group, muscle, exercise, equipment, variations) {
  for (const item of equipment.split(","))
    for (const v of variations.split(","))
      defaultLifts.push([group, muscle, exercise, item, v]);
}
lift("Push", "Chest", "Press", "Dumbbell,Barbell,Machine", "Incline,Flat");
lift("Push", "Chest", "Fly", "Machine,Cable", "Standard");
lift("Push", "Shoulders", "Lateral raise", "Dumbbell,Cable", "Standing,Seated");
lift("Push", "Shoulders", "Shoulder press", "Dumbbell,Machine", "Seated");
lift("Push", "Triceps", "Pushdown", "Cable", "Rope,Bar");
lift("Push", "Triceps", "Overhead extension", "Cable,Dumbbell", "Two hands");
lift("Pull", "Back", "Lat pulldown", "Cable", "Wide grip,Neutral grip");
lift("Pull", "Back", "Row", "Machine", "Chest-supported");
lift("Pull", "Back", "Row", "Cable", "Seated");
lift("Pull", "Back", "Row", "Dumbbell", "Single arm,Chest-supported");
lift("Pull", "Rear delts", "Reverse fly", "Machine,Cable", "Standard");
lift("Pull", "Biceps", "Curl", "Dumbbell", "Incline,Hammer");
lift("Pull", "Biceps", "Curl", "Cable", "Standard");
lift("Legs", "Quads", "Squat", "Barbell", "Back,Front");
lift("Legs", "Quads", "Leg press", "Machine", "Standard");
lift("Legs", "Quads", "Extension", "Machine", "Seated");
lift("Legs", "Hamstrings", "Romanian deadlift", "Barbell,Dumbbell", "Standard");
lift("Legs", "Hamstrings", "Curl", "Machine", "Seated,Lying");
lift("Legs", "Glutes", "Hip thrust", "Barbell,Machine", "Standard");
lift("Legs", "Calves", "Calf raise", "Machine", "Standing,Seated");
const options = {
  foods: defaultFoods,
  lifts: defaultLifts,
  flavours: [
    ["Classic", "Salt, pepper, chilli powder and lemon", 0],
    ["Pepper-lemon", "Black pepper, lemon zest and juice", 0],
    ["Chilli-garlic", "Chilli flakes, garlic and salt", 0],
    ["Tandoori", "Whole-milk curd, tandoori masala and lemon", 40],
  ],
  sides: [
    ["Cucumber", 100],
    ["Onion · raw", 50],
    ["Carrot · raw", 0],
    ["White rice · cooked", 0],
  ],
  spices: ["Mild", "Medium", "Hot"],
  sets: ["Warm-up", "Working", "Drop"],
  rest: [60, 90, 120],
  cook: [15, 18, 20, 5],
  ranges: [7, 30, 90],
  units: ["kg", "lb"],
  portions: ["Grams", "Pieces", "Scoops"],
};
const fields = {
  foods:
    "Category | food | variation | kcal | protein | carbs | fat | portion g or scoop key",
  lifts: "Split | muscle | exercise | equipment | variation",
  flavours: "Flavour | seasoning | curd grams per 200 g",
  sides: "Exact food name (including · variation) | grams per 200 g",
  spices: "Spice levels",
  sets: "Set types",
  rest: "Rest seconds",
  cook: "Cooking minutes",
  ranges: "Chart days",
};
