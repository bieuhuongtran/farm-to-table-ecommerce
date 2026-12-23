// Display groups inferred from names, separate from the provincial OCOP record.
export const groups = [
  ["Trái cây", "grapes", /^(nho|na |dâu|mận|cam )/i],
  ["Đồ sấy & mứt", "mango", /mứt|long nhãn|thanh long|xoài|chuối|hồng giòn|đu đủ|^mơ/i],
  ["Trà & cà phê", "teacup_without_handle", /^(chè|trà|cà phê|aratay)/i],
  ["Thịt & cá", "cut_of_meat", /^(thịt|cá |lạp|ruốc)/i],
  ["Mật ong", "honey_pot", /^(mật ong|sữa ong)/i],
  ["Rau củ & nấm", "leafy_green", /^(nấm|đông trùng|tỏi|hoa |cà chua|khoai|măng)/i],
  ["Sữa & nước uống", "glass_of_milk", /^(bộ sản phẩm sữa|nước|siro)/i],
  ["Gạo & gia vị", "sheaf_of_rice", /./]
];

const pictures = [
  [/^trà|^chè/i,"teacup_without_handle"], [/cà phê|coffee/i,"hot_beverage"],
  [/^mận/i,"cherries"], [/^dâu/i,"strawberry"], [/^chuối/i,"banana"],
  [/^cam /i,"tangerine"], [/^cà chua/i,"tomato"], [/^tỏi/i,"garlic"],
  [/^khoai/i,"potato"], [/nấm/i,"mushroom"], [/^hạt/i,"chestnut"],
  [/cá /i,"fish"], [/^ch[ẩẳ]m/i,"hot_pepper"], [/^miến/i,"bowl_with_spoon"],
  [/^mứt/i,"jar"], [/^nước|^siro/i,"beverage_box"], [/^mơ|^hồng/i,"peach"]
];

export function displayRecord(product) {
  const name = product.name || "";
  const index = /sấy|mứt/i.test(name) && /^(mận|dâu)/i.test(name) ? 1 :
    groups.findIndex(([, , match]) => match.test(name));
  const [category, picture] = groups[index] || groups.at(-1);
  return {...product, category, tone: index, picture: pictures.find(([match]) => match.test(name))?.[1] || picture};
}

export function readSaved() {
  try {
    return new Set(JSON.parse(localStorage.getItem("mualanh.saved") || "[]"));
  } catch { return new Set(); }
}
