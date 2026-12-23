import { pipeline } from "../transformers/transformers-4-3-2.js";

export async function load_embed_model(config) {
  if (config.model !== undefined) {
    return config
  }

  console.log("loading model", config)

  const model = await pipeline(config.type, config.name, config.args);
  return {...config, model}
}


export async function process_embed_data(embed_config, data, batchSize=32) {
  if (embed_config.model === undefined) {
    return false;
  }

  // Process in batches
  let output = []

  for (let i = 0; i < data.length; i += batchSize) {
    const batch = data.slice(i, i + batchSize);
    const embeddings = await embed_config.model(batch, embed_config.runtime_args);

    batch.forEach((text, index) => {
      output.push(Array.from(embeddings[index].data))
    })
  }

  return output
}


export async function populate_embed_data(embed_config, words, max_dims) {
  let labels = [],
      data = [];

  words.forEach(word => {
    labels.push(word.label);
    data.push(word.text);
  });

  const embeddings = await process_embed_data(embed_config, data);
  let nodes = [];

  labels.forEach((label, index) => {

    let v = embeddings[index]
    if (max_dims !== undefined) {
      v = embeddings[index].slice(0, max_dims)
    }

    nodes.push({
      id: label,
      label: label,
      vector: v,
      text: data[index]
    })
  });

  return nodes;
}
