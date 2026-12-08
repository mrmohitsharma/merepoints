-- People search "furniture shop", not "furniture & interior shop". The address (/ajmer/furniture-and-interior-shops/) stays the same.
UPDATE categories SET shops_label = 'Furniture shops', shops_label_hi = 'फ़र्नीचर की दुकानें' WHERE code = 'furniture';
