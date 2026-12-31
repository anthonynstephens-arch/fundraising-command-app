// Verified supplier sheets, 2026-12-31. Keep both supplier and product ID
// in the key because a style can have different supplier specifications.
const measurements:Record<string,unknown[]> = {
  "san:31906:NKDX6720": [
    {
      "kind": "garment",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "4/6",
            "8/10",
            "12/14",
            "16/18",
            "20/22"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "24 3/8",
            "24 3/4",
            "25 5/8",
            "26 3/8",
            "27 1/8"
          ]
        },
        {
          "label": "Bust",
          "values": [
            "20 5/8",
            "22",
            "23 3/8",
            "25 3/8",
            "27 3/8"
          ]
        },
        {
          "label": "Set in Sleeve Length",
          "values": [
            "25 1/4",
            "25 1/2",
            "25 3/4",
            "26",
            "26 1/4"
          ]
        }
      ]
    }
  ],
  "ss:14965:SHMHO": [
    {
      "kind": "specs",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "26 1/2",
            "26 1/2",
            "28 1/2",
            "30 1/2",
            "32 1/2"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "22",
            "24",
            "26",
            "28",
            "30"
          ]
        }
      ]
    }
  ],
  "san:31908:NKDX8734": [
    {
      "kind": "garment",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "4/6",
            "8/10",
            "12/14",
            "16/18",
            "20/22"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "24 1/4",
            "24 5/8",
            "25 3/8",
            "26 1/5",
            "27"
          ]
        },
        {
          "label": "Bust",
          "values": [
            "18 7/8",
            "20 1/4",
            "21 5/8",
            "23 5/8",
            "25 5/8"
          ]
        },
        {
          "label": "Set in Sleeve Length",
          "values": [
            "15 3/8",
            "15 7/8",
            "16 3/8",
            "17",
            "17 5/8"
          ]
        }
      ]
    }
  ],
  "san:31275:DV7312": [
    {
      "kind": "garment",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "4/6",
            "8/10",
            "12/14",
            "16/18",
            "20/22"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "24 1/8",
            "24 5/8",
            "25 3/8",
            "26 1/8",
            "27"
          ]
        },
        {
          "label": "Bust",
          "values": [
            "18 7/8",
            "20 1/4",
            "21 5/8",
            "23 5/8",
            "25 1/2"
          ]
        },
        {
          "label": "Set in Sleeve Length",
          "values": [
            "7 1/2",
            "7 3/4",
            "7 7/8",
            "8 1/8",
            "8 3/8"
          ]
        }
      ]
    }
  ],
  "san:31909:NKDX8787": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "6-7",
            "8-9",
            "10-12",
            "14-16",
            "18-20"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "20 7/8",
            "22",
            "23 1/4",
            "24 5/8",
            "26"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "14 5/8",
            "15 3/8",
            "16 1/2",
            "17 3/4",
            "19 1/8"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "12 5/8",
            "13 3/8",
            "14 1/8",
            "15 1/8",
            "16 3/8"
          ]
        }
      ]
    }
  ],
  "san:31276:DV7317": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "6-7",
            "8-9",
            "10-12",
            "14-16",
            "18-20"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "20 7/8",
            "22",
            "23 1/4",
            "24 5/8",
            "26"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "14 1/2",
            "15 3/8",
            "16 1/2",
            "17 3/4",
            "19"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "12 5/8",
            "13 3/8",
            "14 1/8",
            "15 1/8",
            "16 1/4"
          ]
        }
      ]
    }
  ],
  "san:60384:NKHQ4550": [
    {
      "kind": "garment",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Body Length at Back",
          "values": [
            "29 1/2",
            "30",
            "30 1/2",
            "31",
            "32",
            "33",
            "34"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "19 3/4",
            "21 1/2",
            "23",
            "24",
            "26",
            "28",
            "30"
          ]
        },
        {
          "label": "Set-In Sleeve Length",
          "values": [
            "36",
            "37",
            "37 1/2",
            "38",
            "38 1/2",
            "39 1/2",
            "40"
          ]
        }
      ]
    }
  ],
  "san:31274:DV7299": [
    {
      "kind": "garment",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Body Length at Back",
          "values": [
            "27 7/8",
            "28 3/8",
            "29 1/8",
            "29 7/8",
            "30 5/8",
            "31 1/2",
            "32 1/4"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "19 1/4",
            "20 7/8",
            "22 3/8",
            "24 7/8",
            "26 3/8",
            "28 3/8",
            "30 1/4"
          ]
        },
        {
          "label": "Set in Sleeve Length",
          "values": [
            "9 1/8",
            "9 3/8",
            "9 5/8",
            "9 7/8",
            "10 1/8",
            "10 3/8",
            "10 5/8"
          ]
        }
      ]
    }
  ],
  "san:38979:NKFD9889": [
    {
      "kind": "garment",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "4/6",
            "8/10",
            "12/14",
            "16/18",
            "20/22"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "23 5/8",
            "24",
            "24 3/4",
            "25 5/8",
            "26 3/8"
          ]
        },
        {
          "label": "Bust",
          "values": [
            "20 5/8",
            "22",
            "23 3/8",
            "25 3/8",
            "27 3/8"
          ]
        },
        {
          "label": "Set in Sleeve Length",
          "values": [
            "33 1/4",
            "33 5/8",
            "35 1/4",
            "34 7/8",
            "35 5/8"
          ]
        }
      ]
    }
  ],
  "san:23273:NKDR1499": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Body Length at Back",
          "values": [
            "26 3/8",
            "26 3/4",
            "27 1/8",
            "28",
            "28 3/4",
            "29 1/2",
            "30 1/4",
            "31 1/8"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "20",
            "21 1/2",
            "23 1/4",
            "24 3/4",
            "26 3/4",
            "28 3/4",
            "30 3/4",
            "32 5/8"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "34 1/4",
            "34 7/8",
            "35 1/2",
            "35 7/8",
            "36 5/8",
            "37 3/8",
            "38 1/8",
            "38 3/4"
          ]
        }
      ]
    }
  ],
  "ss:8907:64001LCVC": [
    {
      "kind": "specs",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "26 3/4",
            "27 1/4",
            "27 3/4",
            "28 1/4",
            "28 3/4"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "16 1/2",
            "18 1/2",
            "20 1/2",
            "22 1/2",
            "24 1/2"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        }
      ]
    }
  ],
  "ss:11191:65000": [
    {
      "kind": "specs",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "28",
            "29",
            "30",
            "31",
            "32",
            "33",
            "34"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "18",
            "20",
            "22",
            "24",
            "26",
            "28",
            "30"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        }
      ]
    }
  ],
  "ss:1941:64400": [
    {
      "kind": "specs",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "28",
            "29",
            "30",
            "31",
            "32",
            "33"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "18",
            "20",
            "22",
            "24",
            "26",
            "28"
          ]
        },
        {
          "label": "Sleeve Length (From Center Back)",
          "values": [
            "32 3/4",
            "34 1/2",
            "36 1/4",
            "37 3/4",
            "39 1/4",
            "41"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Sleeve Tolerance",
          "values": [
            "+/-3/4",
            "+/-3/4",
            "+/-3/4",
            "+/-3/4",
            "+/-3/4",
            "+/-3/4"
          ]
        }
      ]
    }
  ],
  "ss:11669:64440CVC": [
    {
      "kind": "specs",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "28",
            "29",
            "30",
            "31",
            "32",
            "33"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "18",
            "20",
            "22",
            "24",
            "26",
            "28"
          ]
        },
        {
          "label": "Sleeve Length (From Center Back)",
          "values": [
            "33 1/2",
            "35",
            "36",
            "37",
            "38",
            "39"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Sleeve Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        }
      ]
    }
  ],
  "san:19976:SF500": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL",
        "5XL"
      ],
      "rows": [
        {
          "label": "Body Length at Back",
          "values": [
            "27",
            "28",
            "29",
            "30",
            "31",
            "32",
            "33",
            "34",
            "35"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "18",
            "20",
            "22",
            "24",
            "26",
            "28",
            "30",
            "32",
            "34"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "33",
            "34",
            "35",
            "36",
            "37",
            "38",
            "39",
            "40",
            "41"
          ]
        }
      ]
    }
  ],
  "ss:12519:SF000B": [
    {
      "kind": "specs",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "20 1/4",
            "21 3/4",
            "23",
            "24 1/2",
            "26"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "16",
            "17",
            "18",
            "19",
            "20"
          ]
        },
        {
          "label": "Sleeve Length (From Center Back)",
          "values": [
            "23 1/2",
            "26 1/2",
            "27 3/4",
            "30 1/4",
            "33"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/- 1",
            "+/- 1",
            "+/- 1",
            "+/- 1",
            "+/- 1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/- 1",
            "+/- 1",
            "+/- 1",
            "+/- 1",
            "+/- 1"
          ]
        },
        {
          "label": "Sleeve Tolerance",
          "values": [
            "+/- 1",
            "+/- 1",
            "+/- 1",
            "+/- 1",
            "+/- 1"
          ]
        }
      ]
    }
  ],
  "san:46978:SF500B": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "6-8",
            "10-12",
            "14-16",
            "18-20",
            "22-24"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "20 1/4",
            "21 3/4",
            "23",
            "24 1/2",
            "26"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "16",
            "17",
            "18",
            "19",
            "20"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "23 1/2",
            "26 1/2",
            "27 3/4",
            "30 1/4",
            "33"
          ]
        }
      ]
    }
  ],
  "ss:11668:SF500B": [
    {
      "kind": "specs",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "20 1/4",
            "21 3/4",
            "23",
            "24 1/2",
            "26"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "16",
            "17",
            "18",
            "19",
            "20"
          ]
        },
        {
          "label": "Sleeve Length (From Center Back)",
          "values": [
            "23 1/2",
            "26 1/2",
            "27 3/4",
            "30 1/4",
            "33"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Sleeve Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        }
      ]
    }
  ],
  "ss:809:64000L": [
    {
      "kind": "specs",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "25 1/2",
            "26",
            "27",
            "28",
            "28 1/2",
            "29"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "17",
            "19",
            "21",
            "23",
            "25",
            "27"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        }
      ]
    }
  ],
  "ss:11196:65000B": [
    {
      "kind": "specs",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "18",
            "20 1/2",
            "22",
            "23 1/2",
            "25"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "14",
            "16",
            "17",
            "18",
            "19"
          ]
        },
        {
          "label": "Numerical Sizes",
          "values": [
            "2-4",
            "6-8",
            "10-12",
            "14-16",
            "18-20"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1",
            "+/-1"
          ]
        }
      ]
    }
  ],
  "ss:16479:RT3102": [
    {
      "kind": "specs",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "27",
            "28",
            "29",
            "30",
            "31",
            "32",
            "33",
            "34"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "18 1/2",
            "20",
            "21 1/2",
            "23",
            "24 1/2",
            "26",
            "27 1/2",
            "29"
          ]
        },
        {
          "label": "Sleeve Length (From Center Back)",
          "values": [
            "33",
            "33 3/4",
            "34 1/2",
            "35 1/4",
            "36",
            "36 3/4",
            "37 1/2",
            "38 1/2"
          ]
        }
      ]
    }
  ],
  "ss:2573:3321": [
    {
      "kind": "specs",
      "sizes": [
        "2T",
        "3T",
        "4T",
        "5/6",
        "7"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "15 1/2",
            "16 1/2",
            "17 1/2",
            "18 1/2",
            "19 1/2"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "12",
            "13",
            "14",
            "15",
            "16"
          ]
        },
        {
          "label": "Sleeve Length",
          "values": [
            "4 3/4",
            "5",
            "5 1/4",
            "5 1/2",
            "5 3/4"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "1",
            "1",
            "1",
            "1",
            "1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "1/2",
            "1/2",
            "1/2",
            "1/2",
            "1/2"
          ]
        }
      ]
    }
  ],
  "ss:584:3311": [
    {
      "kind": "specs",
      "sizes": [
        "2T",
        "3T",
        "4T",
        "5/6"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "14",
            "15",
            "16",
            "18 1/2"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "12",
            "13",
            "14",
            "15"
          ]
        },
        {
          "label": "Sleeve Length",
          "values": [
            "11",
            "11 3/4",
            "12 1/2",
            "14 3/4"
          ]
        }
      ]
    }
  ],
  "san:60482:NE501": [
    {
      "kind": "garment",
      "sizes": [
        "OSFA"
      ],
      "rows": [
        {
          "label": "Bill/Visor Length",
          "values": [
            "2 3/4"
          ]
        },
        {
          "label": "Crown Height",
          "values": [
            "6 5/8"
          ]
        },
        {
          "label": "Width of Front Panel(s)",
          "values": [
            "7 1/4"
          ]
        }
      ]
    }
  ],
  "ss:10793:1501P": [
    {
      "kind": "specs",
      "sizes": [
        "One Size"
      ],
      "rows": [
        {
          "label": "Length",
          "values": [
            "12\""
          ]
        }
      ]
    }
  ],
  "ss:16514:2501KC": [
    {
      "kind": "specs",
      "sizes": [
        "One Size"
      ],
      "rows": [
        {
          "label": "Length",
          "values": [
            "12\""
          ]
        }
      ]
    }
  ],
  "san:373:PWU": [
    {
      "kind": "garment",
      "sizes": [
        "OSFA"
      ],
      "rows": [
        {
          "label": "Bill/Visor Length",
          "values": [
            "2 7/8"
          ]
        },
        {
          "label": "Crown Height",
          "values": [
            "6 1/4"
          ]
        },
        {
          "label": "Width of Front Panel(s)",
          "values": [
            "7 3/8"
          ]
        }
      ]
    }
  ],
  "ss:10669:340": [
    {
      "kind": "specs",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL",
        "5XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "27",
            "27 1/2",
            "28 1/2",
            "29",
            "30",
            "31",
            "32",
            "33",
            "34"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "19",
            "21",
            "22",
            "24",
            "26",
            "28",
            "30",
            "32",
            "34"
          ]
        },
        {
          "label": "Sleeve Length (From Center Back)",
          "values": [
            "33",
            "34",
            "36",
            "37",
            "37 1/2",
            "38 1/2",
            "40 1/2",
            "41 1/2",
            "42 1/2"
          ]
        },
        {
          "label": "Body Length Tolerance",
          "values": [
            "1",
            "1",
            "1",
            "1",
            "1",
            "1",
            "1",
            "1",
            "1"
          ]
        },
        {
          "label": "Chest Tolerance",
          "values": [
            "1",
            "1",
            "1",
            "1",
            "1",
            "1",
            "1",
            "1",
            "1"
          ]
        },
        {
          "label": "Sleeve Tolerance",
          "values": [
            "1/2",
            "1/2",
            "1/2",
            "1/2",
            "1/2",
            "1/2",
            "1/2",
            "1/2",
            "1/2"
          ]
        }
      ]
    }
  ],
  "ss:16844:TT404Y": [
    {
      "kind": "specs",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "21 1/4",
            "22 1/4",
            "23 1/4",
            "24 1/4",
            "25 1/4"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "16 3/8",
            "17 3/8",
            "18 3/8",
            "19 3/8",
            "20 3/8"
          ]
        },
        {
          "label": "Sleeve Length",
          "values": [
            "13 3/8",
            "14 3/8",
            "15 3/8",
            "16 3/8",
            "17 3/8"
          ]
        }
      ]
    }
  ],
  "ss:16843:TT404": [
    {
      "kind": "specs",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Body Length",
          "values": [
            "26 1/2",
            "27 1/2",
            "28 1/2",
            "29 1/2",
            "30 1/2",
            "31",
            "32",
            "33"
          ]
        },
        {
          "label": "Chest Width (Laid Flat)",
          "values": [
            "20",
            "21 1/2",
            "23",
            "24 1/2",
            "26",
            "27 1/2",
            "29",
            "30 1/2"
          ]
        },
        {
          "label": "Sleeve Length",
          "values": [
            "17 1/4",
            "18 1/4",
            "19 1/4",
            "20 1/4",
            "21 1/4",
            "21 3/4",
            "22 3/4",
            "23 3/4"
          ]
        }
      ]
    }
  ],
  "san:1353:C910": [
    {
      "kind": "garment",
      "sizes": [
        "OSFA"
      ],
      "rows": [
        {
          "label": "Width at Center Back",
          "values": [
            "2 1/2"
          ]
        },
        {
          "label": "Width at Center Front",
          "values": [
            "2 3/4"
          ]
        }
      ]
    }
  ],
  "san:1626:PC55": [
    {
      "kind": "garment",
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL",
        "4XL",
        "5XL",
        "6XL"
      ],
      "rows": [
        {
          "label": "Body Length at Back",
          "values": [
            "28",
            "29",
            "30",
            "31",
            "32",
            "33",
            "34",
            "35",
            "36"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "18",
            "20",
            "22",
            "24",
            "26",
            "28",
            "30",
            "32",
            "34"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "16 3/4",
            "17 3/4",
            "18 3/4",
            "19 3/4",
            "20 3/4",
            "21 3/4",
            "22 3/4",
            "23 3/4",
            "24 3/4"
          ]
        }
      ]
    }
  ],
  "san:6465:LPC55": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL",
        "XXL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Body Length at Front",
          "values": [
            "26",
            "26 1/2",
            "27",
            "28",
            "29",
            "30",
            "30 1/2",
            "31"
          ]
        },
        {
          "label": "Bust",
          "values": [
            "18 1/2",
            "19 1/2",
            "20 1/2",
            "22",
            "23 1/2",
            "25",
            "27",
            "29"
          ]
        },
        {
          "label": "Sleeve From Shoulder",
          "values": [
            "14 1/2",
            "15",
            "15 1/2",
            "16",
            "16 1/2",
            "17",
            "17 1/2",
            "17 1/2"
          ]
        }
      ]
    }
  ],
  "san:1139:PC55Y": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL"
      ],
      "rows": [
        {
          "label": "Body Length at Back",
          "values": [
            "19",
            "21",
            "23",
            "25",
            "27"
          ]
        },
        {
          "label": "Chest",
          "values": [
            "14",
            "16",
            "17",
            "18",
            "19"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "11 3/4",
            "13 3/4",
            "14 3/4",
            "15 3/4",
            "16 3/4"
          ]
        }
      ]
    }
  ],
  "san:81073:LST350LS": [
    {
      "kind": "garment",
      "sizes": [
        "XS",
        "S",
        "M",
        "L",
        "XL",
        "XXL",
        "3XL",
        "4XL"
      ],
      "rows": [
        {
          "label": "Numeric size",
          "values": [
            "2",
            "4/6",
            "8/10",
            "12/14",
            "16/18",
            "20/22",
            "24/26",
            "28/30"
          ]
        },
        {
          "label": "Body Length at Back",
          "values": [
            "25",
            "25 1/2",
            "26",
            "26 1/2",
            "27",
            "27 1/2",
            "28",
            "28 1/2"
          ]
        },
        {
          "label": "Bust",
          "values": [
            "17 3/4",
            "18 3/4",
            "19 3/4",
            "21 1/4",
            "22 3/4",
            "24 1/4",
            "26 1/4",
            "28 1/4"
          ]
        },
        {
          "label": "Sleeve Length from Center Back",
          "values": [
            "31",
            "31 1/2",
            "32",
            "32 5/8",
            "33 1/4",
            "33 7/8",
            "34 1/4",
            "34 5/8"
          ]
        }
      ]
    }
  ],
  "san:8981:STC37": [
    {
      "kind": "garment",
      "sizes": [
        "OSFA"
      ],
      "rows": [
        {
          "label": "Beanie Cuff Height",
          "values": [
            "3"
          ]
        },
        {
          "label": "Beanie Length",
          "values": [
            "11 5/8"
          ]
        },
        {
          "label": "Beanie Width",
          "values": [
            "10"
          ]
        }
      ]
    }
  ]
}

export function GET(request:Request){
  const p=new URL(request.url).searchParams
  const key=[p.get('src'),p.get('id'),p.get('style')].join(':')
  const tables=measurements[key]
  if(!tables)return Response.json({tables:[]},{status:404})
  return Response.json({tables},{headers:{"Cache-Control":"public, max-age=3600, s-maxage=86400"}})
}
