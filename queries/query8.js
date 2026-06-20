db.current_order.aggregate([
  {
    "$addFields": {
      "items_all": {
        "$concatArrays": [
          { "$ifNull": ["$items.fresh", []] },
          { "$ifNull": ["$items.others", []] }
        ]
      }
    }
  },

  { "$unwind": "$items_all" },

  {
    "$project": {
      "_id": 0,
      "current_order_id": 1,
      "customer_id": 1,
      "bought_product_id": "$items_all.product_id"
    }
  },

  {
    "$lookup": {
      "from": "products",
      "localField": "bought_product_id",
      "foreignField": "product_id",
      "as": "bought"
    }
  },
  {
    "$unwind": {
      "path": "$bought",
      "preserveNullAndEmptyArrays": true
    }
  },

  {
    "$lookup": {
      "from": "past_order",
      "let": { "pid": "$bought_product_id" },
      "pipeline": [
        {
          "$addFields": {
            "items_all": {
              "$concatArrays": [
                { "$ifNull": ["$items.fresh", []] },
                { "$ifNull": ["$items.others", []] }
              ]
            }
          }
        },

        {
          "$match": {
            "$expr": { "$gte": [{ "$size": "$items_all" }, 2] }
          }
        },

        { "$unwind": "$items_all" },

        {
          "$group": {
            "_id": "$past_order_id",
            "products_in_order": {
              "$addToSet": "$items_all.product_id"
            }
          }
        },

        {
          "$match": {
            "$expr": {
              "$gte": [{ "$size": "$products_in_order" }, 2]
            }
          }
        },

        {
          "$project": {
            "pairs": {
              "$reduce": {
                "input": "$products_in_order",
                "initialValue": [],
                "in": {
                  "$concatArrays": [
                    "$$value",
                    {
                      "$map": {
                        "input": "$products_in_order",
                        "as": "p2",
                        "in": ["$$this", "$$p2"]
                      }
                    }
                  ]
                }
              }
            }
          }
        },

        { "$unwind": "$pairs" },

        {
          "$project": {
            "a": { "$arrayElemAt": ["$pairs", 0] },
            "b": { "$arrayElemAt": ["$pairs", 1] }
          }
        },

        {
          "$match": {
            "$expr": { "$lt": ["$a", "$b"] }
          }
        },

        {
          "$group": {
            "_id": { "a": "$a", "b": "$b" },
            "times_bought_together": { "$sum": 1 }
          }
        },

        {
          "$match": {
            "times_bought_together": { "$gte": 2 }
          }
        },

        {
          "$match": {
            "$expr": {
              "$or": [
                { "$eq": ["$_id.a", "$$pid"] },
                { "$eq": ["$_id.b", "$$pid"] }
              ]
            }
          }
        },

        {
          "$project": {
            "_id": 0,
            "recommended_product_id": {
              "$cond": [
                { "$eq": ["$_id.a", "$$pid"] },
                "$_id.b",
                "$_id.a"
              ]
            },
            "times_bought_together": 1
          }
        },

        { "$sort": { "times_bought_together": -1 } },
        { "$limit": 1 }
      ],
      "as": "rec"
    }
  },

  { "$unwind": "$rec" },

  {
    "$lookup": {
      "from": "products",
      "localField": "rec.recommended_product_id",
      "foreignField": "product_id",
      "as": "recommended"
    }
  },
  {
    "$unwind": {
      "path": "$recommended",
      "preserveNullAndEmptyArrays": true
    }
  },

  {
    "$project": {
      "customer_id": 1,
      "product_being_bought": "$bought.name",
      "recommended_product": "$recommended.name",
      "times_bought_together": "$rec.times_bought_together"
    }
  }
]);
{
  customer_id: 'CUST011',
  product_being_bought: 'Berry Smoothie',
  recommended_product: 'Butter Croissant',
  times_bought_together: 3
}
