import fs from "node:fs";

const read = (f) => JSON.parse(fs.readFileSync(`data/twiggy_genie_v1/${f}.json`, "utf8"));
const restaurants = new Map(read("restaurants").map((r) => [r.id, r]));
const dishes = read("dishes");

function check(id, city, pattern, veg, avoid = "") {
  const found = dishes.filter((d) => {
    const r = restaurants.get(d.restaurant_id);
    return r.city === city && r.is_open && pattern.test(d.name) && (!veg || d.veg_type === "veg") && !d.allergens.includes(avoid);
  });
  const cheapest = found.length ? Math.min(...found.map((d) => d.price)) : "none";
  console.log(`Task ${id}: ${found.length} dishes, cheapest ${cheapest}`);
}

check(5, "Pune", /paneer biryani/i, true);
check(15, "Delhi", /chicken biryani/i, false);
check(20, "Mumbai", /brownie|custard|gulab|rasmalai|chikki/i, true, "tree_nut");
