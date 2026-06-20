db.stores.aggregate([
  { "$unwind": "$items_available" },

  { "$match": { "items_available.product_id": "PROD202" } },

  { "$addFields": { "qty": "$items_available.quantity" } },

  {
    "$lookup": {
      "from": "products",
      "localField": "items_available.product_id",
      "foreignField": "product_id",
      "as": "p"
    }
  },
  { "$unwind": "$p" },

  { "$match": { "p.segment": "fresh" } },

  { "$sort": { "qty": 1 } },

  {
    "$group": {
      "_id": "$p.product_id",
      "product_name": { "$first": "$p.name" },
      "stores_list": {
        "$push": {
          "store_id": "$store_id",
          "store_name": "$name",
          "qty": "$qty"
        }
      }
    }
  },

  {
    "$project": {
      "_id": 0,
      "product_id": "$_id",
      "product_name": 1,
      "to": { "$arrayElemAt": ["$stores_list", 0] },
      "from": { "$arrayElemAt": ["$stores_list", -1] },
      "target_stock": { "$literal": 10 },
      "safety_stock": { "$literal": 5 }
    }
  },

  {
    "$match": {
      "$expr": { "$ne": ["$to.store_id", "$from.store_id"] }
    }
  },

  {
    "$addFields": {
      "receiver_need": {
        "$max": [{ "$subtract": ["$target_stock", "$to.qty"] }, 0]
      },
      "donor_available": {
        "$max": [{ "$subtract": ["$from.qty", "$safety_stock"] }, 0]
      }
    }
  },

  {
    "$addFields": {
      "transfer_qty": {
        "$min": ["$receiver_need", "$donor_available"]
      }
    }
  },

  {
    "$match": {
      "$expr": { "$gt": ["$transfer_qty", 0] }
    }
  },

  {
    "$project": {
      "product_id": 1,
      "product_name": 1,
      "to_store_id": "$to.store_id",
      "current_qty": "$to.qty",
      "from_store_id": "$from.store_id",
      "from_qty": "$from.qty",
      "transfer_qty": 1,
      "rules": {
        "target_stock": "$target_stock",
        "safety_stock": "$safety_stock"
      }
    }
  }
]);
