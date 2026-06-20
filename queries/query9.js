// Customer purchase history + “repeat purchase” items (“Buy Again”)

const pipeline = [
  { $match: { "items.fresh": { $ne: [] } } },

  { $unwind: "$items.fresh" },

  { $group: {
      _id: { customer_id: "$customer_id", product_id: "$items.fresh.product_id" },
      order_ids: { $addToSet: "$past_order_id" },
      total_qty: { $sum: "$items.fresh.quantity" },
      last_purchase_date: { $max: "$date" }
  }},

  { $addFields: { order_count: { $size: "$order_ids" } } },

  { $match: { order_count: { $gt: 1 } } },

  { $lookup: {
      from: "products",
      localField: "_id.product_id",
      foreignField: "product_id",
      as: "p"
  }},

  { $addFields: { p: { $first: "$p" } } },

  // Final output
  { $project: {
      _id: 0,
      customer_id: "$_id.customer_id",
      recommended_product: "$p.name",

      // convert timestamp to "YYYY-MM-DD"
      last_purchase_date: {
        $dateToString: {
          format: "%Y-%m-%d",
          date: { $toDate: "$last_purchase_date" }
        }
      }
  }}
];

db.past_order.aggregate(pipeline);
