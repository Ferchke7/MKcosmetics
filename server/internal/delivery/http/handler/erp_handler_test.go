package handler

import "testing"

func TestParseGS1Barcode(t *testing.T) {
	// Plain EAN-13
	gtin, exp, lot := ParseGS1Barcode("8801042581131")
	if gtin != "8801042581131" || exp != "" || lot != "" {
		t.Fatalf("unexpected plain parse: gtin=%q exp=%q lot=%q", gtin, exp, lot)
	}

	// Parenthesized GS1-128 / DataMatrix
	gtin, exp, lot = ParseGS1Barcode("(01)08801051942019(17)281130(10)LG2611A")
	if gtin != "8801051942019" || exp != "2028-11-30" || lot != "LG2611A" {
		t.Fatalf("unexpected GS1 parens parse: gtin=%q exp=%q lot=%q", gtin, exp, lot)
	}

	// Raw FNC1-delimited GS1
	gtin, exp, lot = ParseGS1Barcode("01088096430181281728081510TTT808")
	if gtin != "8809643018128" || exp != "2028-08-15" || lot != "TTT808" {
		t.Fatalf("unexpected GS1 raw parse: gtin=%q exp=%q lot=%q", gtin, exp, lot)
	}
}

func TestLookupGS1Country(t *testing.T) {
	cases := map[string]string{
		"8801042581131": "Южная Корея",
		"4901234567890": "Япония",
		"4601234567890": "Россия",
		"4871234567890": "Казахстан",
		"4781234567890": "Узбекистан",
	}
	for code, want := range cases {
		if got := LookupGS1Country(code); got != want {
			t.Errorf("LookupGS1Country(%q) = %q, want %q", code, got, want)
		}
	}
}

func TestEstimateWeightFromText(t *testing.T) {
	if got := estimateWeightFromText("Numbuzin No.5 Mask (200g)", "Маски"); got != 200 {
		t.Errorf("expected 200, got %d", got)
	}
	if got := estimateWeightFromText("O HUI Age Recovery 3pcs Special Set", "Наборы"); got != 1100 {
		t.Errorf("expected 1100, got %d", got)
	}
}
