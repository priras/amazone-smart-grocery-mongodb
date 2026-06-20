//Query-6: Partner Payout Model: 

const EndDate = new Date("2026-01-14T00:00:00.000Z");
const last30Days = new Date(EndDate.getTime() - (30 * 24 * 60 * 60 * 1000));
db.partner_delivery.aggregate([
  // Filter last 30 days
  {
    $match: {
      partner_id: { $ne: null },
      date: {
        $gte: last30Days,
        $lt: EndDate
      }
    }
  },
  // Group by partner
  {
    $group: {
      _id: "$partner_id",
      orders_delivered_30d: { $sum: 1 },
      avg_rating_30d: { $avg: "$rating" },
      rating_count_30d: { $sum: { $cond: [{ $ne: ["$rating", null] }, 1, 0] } }
    }
  },
  // Calculate payout
  {
    $addFields: {
      base_payout: { $multiply: ["$orders_delivered_30d", 1.5] },
      rating_pay: {
        $switch: {
          branches: [
            { case: { $gte: ["$avg_rating_30d", 4.5] }, then: 0.90 },
            { case: { $gte: ["$avg_rating_30d", 4.0] }, then: 0.80 },
            { case: { $gte: ["$avg_rating_30d", 3.5] }, then: 0.70 },
            { case: { $lt: ["$avg_rating_30d", 3.5] }, then: 0.60 }
          ],
          default: 0.50
        }
      }
    }
  },
  {
    $addFields: {
      total_payout: { $sum: ["$base_payout", "$rating_pay"] }
    }
  },
  // output
  {
    $project: {
      _id: 0,
      partner_id: "$_id",
      orders_delivered_30d: 1,
      avg_rating_30d: { $round: ["$avg_rating_30d", 2] },
      rating_count_30d: 1,
      base_payout: { $round: ["$base_payout", 2] },
      rating_pay: { $round: ["$rating_pay", 2] },
      total_payout: { $round: ["$total_payout", 2] }
    }
  },
  // Sort by payout
  {
    $sort: { total_payout: -1 }
  }
]);
