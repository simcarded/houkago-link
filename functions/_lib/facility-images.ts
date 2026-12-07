import images from '../../src/data/facilityImages';

const imageList = images as Array<{
  index: number;
  url: string;
  title: string;
  creator: string;
  source: string;
  license: string;
}>;

const seededIds = [
  'sp-sakae-civic', 'sp-meieki-corp', 'sp-tempaku-hall', 'sp-ichinomiya-station',
  'sp-kasugai-tech', 'sp-okazaki-bank', 'sp-toyohashi-plaza', 'sp-handa-port',
];

export function getFacilityImage(id: string) {
  const demoMatch = /^demo-aichi-(\d{3})$/.exec(id);
  const demoNumber = demoMatch ? Number(demoMatch[1]) : 0;
  const imageIndex = demoNumber >= 1 && demoNumber <= 100 ? 8 + Math.ceil(demoNumber * 85 / 100) : seededIds.indexOf(id) + 1;
  const image = imageList.find((item) => item.index === imageIndex);
  if (!image) return {};
  return {
    imageUrl: image.url,
    imageCredit: image.creator || image.title,
    imageSourceUrl: image.source,
    imageLicenseUrl: image.license,
  };
}
